import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Route, Router, RouterStateSnapshot, UrlTree, provideRouter } from '@angular/router';
import { routesProfessionnelles } from '../ms4-missions-offers/espace-professionnel/espace-professionnel.routes';
import { routes } from '../app.routes';
import { CATALOGUE_ROUTES } from '../ms2-produit-offreTouristique/admin/catalogue.routes';
import { compteValideGuard, profilEspace, roleGuard } from './auth.guard';
import { NAV_ADMIN } from '../espaces/admin/admin-nav';
import { SeConnecter } from './se-connecter/se-connecter';
import { Session } from './session';

describe('roleGuard', () => {
  const essayer = (role: string | null, garde = roleGuard('TOURISTE')) => {
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: Session, useValue: { connecte: () => (role ? { id: 1, role } : null) } }],
    });
    const etat = { url: '/touriste/reservation/4' } as RouterStateSnapshot;
    const r = TestBed.runInInjectionContext(() => garde({} as ActivatedRouteSnapshot, etat));
    return r instanceof UrlTree ? TestBed.inject(Router).serializeUrl(r) : r;
  };

  it('laisse passer le bon rôle', () => expect(essayer('TOURISTE')).toBe(true));
  it('envoie un visiteur à la connexion en gardant la page demandée', () =>
    expect(essayer(null)).toBe('/login?retour=%2Ftouriste%2Freservation%2F4'));
  it('ne garde pas la page pour un autre rôle (évite une boucle)', () => expect(essayer('PRESTATAIRE')).toBe('/login'));

  it('ouvre /profil dans l’espace de chaque rôle', () => {
    const attendu = { TOURISTE: '/touriste/profil', PRESTATAIRE: '/prestataire/profil', ADMIN: '/admin/profil', GUIDE: '/professionnel/profil', CHAUFFEUR: '/professionnel/profil' };
    for (const [role, url] of Object.entries(attendu)) {
      TestBed.resetTestingModule();
      expect(essayer(role, profilEspace as ReturnType<typeof roleGuard>), role).toBe(url);
      if (typeof url === 'string') expect([...routes, ...(routesProfessionnelles[0].children ?? [])].some((r) => '/' + r.path === url), url).toBe(true);
    }
  });

  it("n'accepte qu'une adresse de retour interne", () => {
    expect(SeConnecter.interne('/touriste/reservation/4')).toBe('/touriste/reservation/4');
    for (const url of [null, '', 'https://exemple.com', '//exemple.com', '/\\exemple.com', '/login?retour=/x']) {
      expect(SeConnecter.interne(url)).toBeNull();
    }
  });

  it('le menu admin ne mène qu’à des pages existantes et réservées à l’admin', () => {
    const pages = [...routes, ...CATALOGUE_ROUTES];
    for (const { link } of NAV_ADMIN.flatMap((n) => [n, ...(n.sub ?? [])])) {
      const page = pages.find((r) => '/' + r.path === link) ??
        pages.find((r) => r.children?.some((c) => `/${r.path}/${c.path}` === link));
      expect(page, link).toBeTruthy();
      TestBed.resetTestingModule();
      expect(essayer(null, page!.canActivate?.[0] as ReturnType<typeof roleGuard>), link).toContain('/login?retour=');
    }
  });

  it('réserve le recrutement admin aux administrateurs', () => {
    for (const chemin of ['admin/missions', 'admin/toutes-missions', 'admin/hub', 'admin/offres-pro']) {
      const page = routes.find(r => r.path === chemin)!;
      expect(page.children?.[0].data?.['administration']).toBe(true);
      const garde = page.canActivate![0] as ReturnType<typeof roleGuard>;
      for (const role of ['ADMIN', 'PRESTATAIRE', 'GUIDE', 'CHAUFFEUR', 'TOURISTE']) {
        TestBed.resetTestingModule();
        expect(essayer(role, garde)).toBe(role === 'ADMIN' ? true : '/login');
      }
    }
  });

  it('bloque les pages prestataire d’un compte non validé, sauf son profil (dépôt des documents)', async () => {
    const pages = [...routes, ...CATALOGUE_ROUTES].filter((r: Route) => /^prestataire(\/|$)/.test(r.path ?? ''));
    expect(pages.length).toBeGreaterThan(5);
    for (const r of pages) expect(r.canActivate?.includes(compteValideGuard), r.path).toBe(r.path !== 'prestataire/profil');

    for (const [statut, attendu] of [['EN_ATTENTE_VALIDATION', '/compte-en-attente'], ['REFUSE', '/compte-en-attente'], ['ACTIF', true]]) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [provideRouter([]),
        { provide: Session, useValue: { connecte: () => ({ id: 1, role: 'PRESTATAIRE' }), statutCompte: async () => statut } }] });
      const r = await TestBed.runInInjectionContext(() => compteValideGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot));
      expect(r instanceof UrlTree ? TestBed.inject(Router).serializeUrl(r) : r, String(statut)).toBe(attendu);
    }
  });

  it('protège toutes les pages touriste et prestataire', () => {
    const espaces = [...routes, ...CATALOGUE_ROUTES].filter((r: Route) => /^(touriste|prestataire)(\/|$)/.test(r.path ?? ''));
    expect(espaces.length).toBeGreaterThan(10);
    for (const r of espaces) {
      // Un visiteur doit être refusé par la première garde de la route.
      TestBed.resetTestingModule();
      expect(essayer(null, r.canActivate?.[0] as ReturnType<typeof roleGuard>), r.path).toContain('/login?retour=');
    }
  });
});
