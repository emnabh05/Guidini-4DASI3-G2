import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session } from './session';

/** Session avec un faux Keycloak : aucun appel réseau. */
function ouvrir(jeton: Record<string, unknown>, reponse: Response) {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const session = TestBed.inject(Session);
  const keycloak = {
    authenticated: true, token: 'ancien', tokenParsed: jeton, init: vi.fn(async () => true),
    updateToken: vi.fn(async () => {
      Object.assign(keycloak, { token: 'nouveau', tokenParsed: { guidini_id: 42, realm_access: { roles: ['TOURISTE'] }, given_name: 'Sami' } });
      return true;
    }),
  };
  Object.assign(session, { keycloak });
  const appels = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) =>
    String(url).endsWith('/premiere-connexion') ? reponse : new Response(null, { status: 404 }));
  const premieres = () => appels.mock.calls.filter(([url]) => String(url).endsWith('/premiere-connexion'));
  return { session, keycloak, premieres };
}

describe('première connexion avec Google', () => {
  afterEach(() => {
    clearInterval((TestBed.inject(Session) as unknown as { actualisation: ReturnType<typeof setInterval> }).actualisation);
    vi.restoreAllMocks();
  });

  it('crée le compte dans MS1 puis ouvre la session avec le nouveau jeton', async () => {
    const { session, premieres } = ouvrir({ realm_access: { roles: ['offline_access'] } }, new Response('{}', { status: 200 }));
    await session.initialiser();
    expect(premieres()).toHaveLength(1);
    expect(session.connecte()).toMatchObject({ id: 42, role: 'TOURISTE' });
  });

  it('explique un refus et n’ouvre pas de session', async () => {
    const { session, keycloak } = ouvrir({}, new Response('{"message":"E-mail déjà utilisé"}', { status: 409 }));
    await session.initialiser();
    expect(session.connecte()).toBeNull();
    expect(session.erreurConnexion()).toBe('E-mail déjà utilisé');
    expect(keycloak.updateToken).not.toHaveBeenCalled();
  });

  it('n’appelle pas MS1 pour un compte Guidini existant', async () => {
    const { session, premieres } = ouvrir({ guidini_id: 7, realm_access: { roles: ['GUIDE'] } }, new Response(null, { status: 500 }));
    await session.initialiser();
    expect(premieres()).toHaveLength(0);
    expect(session.connecte()?.id).toBe(7);
  });
});
