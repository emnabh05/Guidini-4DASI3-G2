import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session } from '../session';
import { AdminHistorique } from './admin-historique';

const ligne = (id: number, role: string, evenements: object[]) => ({
  idUtilisateur: id, nom: 'N', prenom: `P${id}`, email: '', role, statut: 'ACTIF', nombreReservations: 0,
  derniereActivite: null, reservations: [], evenements,
});

describe('historique des comptes', () => {
  it("affiche les actions de l'admin et se met à jour après une décision", () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]),
        { provide: Session, useValue: { token: () => 't' } }],
    });
    const http = TestBed.inject(HttpTestingController);
    const page = TestBed.createComponent(AdminHistorique);
    page.detectChanges();
    const touriste = ligne(2, 'TOURISTE', []);
    http.expectOne('/api/admin/historique').flush({
      utilisateurs: [ligne(1, 'ADMIN', [{ action: 'Publication validée', detail: 'Médina', date: null }]), touriste],
      sourcesIndisponibles: [],
    });
    page.componentInstance.basculer(1);
    page.detectChanges();
    expect(page.nativeElement.querySelector('.evenements').textContent).toContain('Médina');

    page.componentInstance.changer(touriste as never, 'SUSPENDU');
    http.expectOne('/api/admin/utilisateurs/2/statut').flush({ statut: 'SUSPENDU' });
    page.detectChanges();
    expect(page.nativeElement.querySelector('.evenements')).not.toBeNull(); // la liste ne disparaît pas
    http.expectOne('/api/admin/historique').flush({
      utilisateurs: [ligne(1, 'ADMIN', [{ action: 'Compte suspendu', detail: 'P2 N', date: '2026-12-30T10:00:00' }]), touriste],
      sourcesIndisponibles: [],
    });
    page.detectChanges();
    expect(page.nativeElement.querySelector('.evenements').textContent).toContain('Compte suspendu');
    http.verify();
  });
});
