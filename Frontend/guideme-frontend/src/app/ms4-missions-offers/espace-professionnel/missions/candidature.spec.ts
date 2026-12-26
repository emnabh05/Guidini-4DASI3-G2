import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { it, expect, vi } from 'vitest';
import { Session } from '../../../ms1-users/session';
import { ApiMs4 } from '../../api-ms4';
import { Mission, MissionsEtat } from '../partage/missions-etat';
import { MissionsDisponibles } from './missions-disponibles';

it.each([['GUIDE', 120], ['CHAUFFEUR', 180]] as const)('dépose une candidature %s', async (role, prix) => {
  const api = {postuler: vi.fn().mockResolvedValue({})};
  const etat = { engagements: signal([]), filtres: signal({}), message: signal(''), charger: vi.fn() };
  TestBed.configureTestingModule({providers: [
    {provide: Session, useValue: {utilisateur: signal({role})}},
    {provide: ApiMs4, useValue: api}, {provide: MissionsEtat, useValue: etat}
  ]});
  const vue = TestBed.createComponent(MissionsDisponibles).componentInstance;
  const dialogue = {showModal: vi.fn(), close: vi.fn()} as unknown as HTMLDialogElement;
  vue.ouvrirFormulaire({id: 7, source: {tarifGuide:120, tarifChauffeur:180}} as Mission, dialogue);
  expect(vue.prix).toBe(prix);
  vue.motivation = '  ';
  await vue.postuler(dialogue);
  expect(api.postuler).not.toHaveBeenCalled();
  vue.motivation = ' Disponible à Tunis ';
  await Promise.all([vue.postuler(dialogue), vue.postuler(dialogue)]);
  expect(api.postuler).toHaveBeenCalledTimes(1);
  expect(api.postuler).toHaveBeenCalledWith(7, prix, 'Disponible à Tunis');
  expect(vue.onglet()).toBe('candidatures');
  expect(etat.charger).toHaveBeenCalled();
});
