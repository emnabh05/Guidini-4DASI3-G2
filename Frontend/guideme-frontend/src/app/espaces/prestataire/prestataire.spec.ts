import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { expect, it } from 'vitest';
import { Session } from '../../ms1-users/session';
import { CatalogueStore } from '../../ms2-produit-offreTouristique/admin/catalogue.store';
import { ReservationsApi } from '../../ms3-reservations-payments/reservations-api';
import { ApiMs4 } from '../../ms4-missions-offers/api-ms4';
import { Prestataire } from './prestataire';

it('affiche le total des missions et ouvre les liens des missions et offres actives', async () => {
  const mission = { id: 8, titre: 'Visite', statut: 'OUVERTE', dateDebut: '2099-01-01', dateFin: '2099-01-02' };
  const offre = { id: 5, services: 'Transport', statut: 'PUBLIEE', disponibleDu: '2099-01-01', disponibleAu: '2099-01-02' };
  TestBed.configureTestingModule({ providers: [
    provideRouter([]),
    { provide: Session, useValue: { utilisateur: signal({ id: 1, role: 'PRESTATAIRE' }), token: signal(null), photo: signal(null) } },
    { provide: CatalogueStore, useValue: { produits: signal([]), offres: signal([]) } },
    { provide: ReservationsApi, useValue: { listerPourPrestataire: () => of([]) } },
    { provide: ApiMs4, useValue: {
      missions: async () => [mission, { ...mission, id: 9, statut: 'ANNULEE' }],
      offres: async () => [offre, { ...offre, id: 6, disponibleDu: '2000-01-01', disponibleAu: '2000-01-02' }],
    } },
  ] });
  const fixture = TestBed.createComponent(Prestataire);
  fixture.detectChanges();
  await fixture.whenStable();
  const root: HTMLElement = fixture.nativeElement;
  expect(fixture.componentInstance.kpis().find(k => k.label === 'Missions')?.value).toBe('2');
  expect(root.querySelectorAll('.mis .mi')).toHaveLength(1);
  expect(root.querySelector('.mi')?.getAttribute('href')).toBe('/prestataire/missions?detail=8');
  root.querySelectorAll<HTMLButtonElement>('.choix button')[1].click();
  fixture.detectChanges();
  expect(root.querySelectorAll('.mis .mi')).toHaveLength(1);
  expect(root.querySelector('.mi')?.getAttribute('href')).toBe('/prestataire/offres-pro?detail=5');
});
