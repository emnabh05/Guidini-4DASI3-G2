import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { it, expect } from 'vitest';
import { ApiMs4 } from './api-ms4';
import { Session } from '../ms1-users/session';
import { ToutesMissions } from './toutes-missions';

it('consulte les missions des autres comptes et filtre sans proposer de modification', async () => {
  const api = {
    toutesMissions: async () => [
      {id:1, titre:'Visite', lieu:'Tunis', createurId:42, statut:'BROUILLON'},
      {id:2, titre:'Trajet', lieu:'Douz', createurId:8, statut:'OUVERTE'}
    ],
    agence: async () => ({raisonSociale:'Voyages'})
  };
  TestBed.configureTestingModule({providers:[provideRouter([]), {provide:ApiMs4,useValue:api},
    {provide:Session,useValue:{utilisateur:signal({id:8,role:'ADMIN'})}}]});
  const fixture = TestBed.createComponent(ToutesMissions);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  const vue = fixture.componentInstance;
  expect(vue.resultats().length).toBe(2);
  vue.auteur.set('42');
  vue.recherche.set('tunis');
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelectorAll('details').length).toBe(1);
  expect(fixture.nativeElement.querySelector('details').textContent).toContain('Voyages');
  expect(fixture.nativeElement.querySelector('details button')).toBeNull();
  vue.statut.set('OUVERTE');
  expect(vue.resultats()).toHaveLength(0);
});
