import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { Session } from '../../ms1-users/session';

it('actualise le métier et les initiales et ignore la photo du compte précédent', () => {
  const s = TestBed.inject(Session);
  s.utilisateur.set({id:1, role:'GUIDE', prenom:' ines ', nom:'Ali'});
  expect(s.identitePro().initiales).toBe('IA');
  expect(s.identitePro().metier).toBe('Guide touristique');
  s.utilisateur.set({id:2, role:'CHAUFFEUR', prenom:'Mehdi'});
  s.majPhoto(1, 'ancienne');
  expect(s.photo()).toBeNull();
  expect(s.identitePro().metier).toBe('Chauffeur');
  expect(s.identitePro().initiales).toBe('M');
  s.majIdentite('Sami','Ben Amor');
  expect(s.identitePro().nom).toBe('Sami Ben Amor');
  s.majPhoto(2, 'nouvelle');
  expect(s.photo()).toBe('nouvelle');
});
