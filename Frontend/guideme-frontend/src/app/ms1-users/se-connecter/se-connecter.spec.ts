import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { Session, Utilisateur } from '../session';
import { SeConnecter } from './se-connecter';

function ouvrir(retour: string | null, utilisateur: Utilisateur | null = null) {
  const session = { utilisateur: signal(utilisateur), erreurConnexion: signal(''), connecte: () => utilisateur, login: vi.fn() };
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: Session, useValue: session },
      { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(retour ? { retour } : {}) } } }],
  });
  const aller = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  const page = TestBed.createComponent(SeConnecter);
  page.detectChanges();
  return { page, session, aller, bouton: page.nativeElement.querySelector('.primary') as HTMLButtonElement, lien: page.nativeElement.querySelector('.signup a') as HTMLAnchorElement };
}

describe('page de connexion', () => {
  it('lance Keycloak dès le clic et garde la page demandée', () => {
    const { page, session, bouton } = ouvrir('/touriste/favoris');
    bouton.click();
    expect(session.login).toHaveBeenCalledExactlyOnceWith('/login?retour=%2Ftouriste%2Ffavoris');
    expect(page.componentInstance.demande()).toBe('LOADING');
    dispatchEvent(new Event('pageshow')); // retour arrière depuis Keycloak
    expect(page.componentInstance.demande()).toBeNull();
  });

  it('fait montrer au robot le bouton ou le lien survolé', () => {
    const { page, bouton, lien } = ouvrir(null);
    bouton.dispatchEvent(new Event('mouseenter'));
    expect(page.componentInstance.demande()).toBe('POINT_LOGIN');
    bouton.dispatchEvent(new Event('mouseleave'));
    lien.dispatchEvent(new Event('mouseenter'));
    expect(page.componentInstance.demande()).toBe('POINT_REGISTER');
    expect(lien.getAttribute('href')).toBe('/register');
  });

  it("n'annonce la réussite que si Keycloak a ouvert une session", () => {
    const visiteur = ouvrir(null);
    visiteur.bouton.click();
    visiteur.page.detectChanges();
    expect(visiteur.page.nativeElement.textContent).not.toContain('Connexion réussie');
    TestBed.resetTestingModule();
    const { page, aller } = ouvrir(null, { id: 1, role: 'TOURISTE' });
    expect(page.componentInstance.demande()).toBe('SUCCESS');
    expect(page.nativeElement.textContent).toContain('Connexion réussie');
    expect(aller).toHaveBeenCalledWith('/touriste');
  });
});
