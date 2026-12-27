import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { Negociation } from './negociation';

describe('Négociation MS4', () => {
  function ouvrir(agence: boolean) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const fixture = TestBed.createComponent(Negociation);
    const invitation = {
      id: 7, mission: { statut: 'OUVERTE', createurId: 2 },
      statut: 'EN_NEGOCIATION', tarifInitial: 150, tarifPropose: 180, attendAgence: true,
      historique: [2, 3].map((auteurId, i) => ({
        auteurId, action: 'PROPOSER', montant: i ? 180 : 150, horodatage: '2026-12-25T12:00:00Z',
      })),
    };
    fixture.componentRef.setInput('invitation', invitation);
    fixture.componentRef.setInput('agence', agence);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    return { root, invitation, fixture, http: TestBed.inject(HttpTestingController) };
  }

  it('ferme les actions à zéro sans effacer les échanges et conserve les accords', () => {
    vi.useFakeTimers();
    try {
      const { root, invitation, fixture } = ouvrir(true);
      const debut = Date.now();
      const offre = {
        ...invitation,
        historique: invitation.historique.map(e => ({ ...e, horodatage: new Date(debut).toISOString() })),
        dateExpiration: new Date(debut + 60000).toISOString(),
      };
      fixture.componentRef.setInput('invitation', offre);
      fixture.detectChanges();
      expect(root.textContent).toContain('00:01:00');
      vi.advanceTimersByTime(51000);
      fixture.detectChanges();
      expect(root.querySelector('.urgent')).toBeTruthy();
      vi.advanceTimersByTime(9000);
      fixture.detectChanges();
      expect(root.textContent).toContain('Invitation expirée');
      expect(root.querySelector('button')).toBeNull();
      expect(root.querySelectorAll('.echange').length).toBe(2);
      fixture.componentRef.setInput('invitation', { ...offre, statut: 'ACCEPTEE', tarifFinal: 180 });
      fixture.detectChanges();
      expect(root.textContent).toContain('Tarif accepté');
      expect(root.querySelector('[role=timer]')).toBeNull();
      fixture.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('envoie la révision sans renvoyer de prix quand le prestataire accepte', async () => {
    const { root, http, fixture } = ouvrir(true);
    expect(root.querySelectorAll('.echange').length).toBe(2);
    root.querySelector<HTMLButtonElement>('.valider')!.click();
    const req = http.expectOne('/api/invitations/7/negociation');
    expect(req.request.method).toBe('POST');
    expect(JSON.parse(req.request.serializeBody() as string)).toEqual({action: 'ACCEPTER', revision: 2});
    req.flush({});
    await fixture.whenStable();
    http.verify();
  });

  it('le professionnel attend la réponse et ne peut plus se retirer après sélection', () => {
    const { root, fixture, invitation } = ouvrir(false);
    expect(root.textContent).toContain('Retirer ma candidature');
    expect(root.textContent).not.toContain('Contre-proposer');
    fixture.componentRef.setInput('invitation', { ...invitation, statut: 'RETENUE', tarifFinal: 180 });
    fixture.detectChanges();
    expect(root.textContent).toContain('Mission confirmée');
    expect(root.querySelector('button')).toBeNull();
  });

  it('prévient que l’accord sur une invitation ciblée réserve les dates', () => {
    const { root, fixture, invitation } = ouvrir(true);
    fixture.componentRef.setInput('invitation', {...invitation, origineInvitation:'DEPUIS_OFFRE', offreId:81});
    fixture.detectChanges();
    expect(root.textContent).toContain('Offre n°81');
    expect(root.textContent).toContain('confirme la mission');
  });

  it('une contre-proposition renvoie le nouveau prix et la révision affichée', async () => {
    const { root, http, fixture } = ouvrir(true);
    const boutons = Array.from(root.querySelectorAll('button'));
    boutons.find(b => b.textContent.includes('Contre-proposer'))!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    const prix = root.querySelector('input')!;
    prix.value = '165';
    prix.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('form .valider')!.click();
    const req = http.expectOne('/api/invitations/7/negociation');
    expect(req.request.body).toEqual({action: 'PROPOSER', montant: 165, revision: 2});
    req.flush({});
    await fixture.whenStable();
    http.verify();
  });
});
