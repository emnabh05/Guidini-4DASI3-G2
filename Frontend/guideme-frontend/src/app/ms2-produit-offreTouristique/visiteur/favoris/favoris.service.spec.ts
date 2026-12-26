import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Session } from '../../../ms1-users/session';
import { Favoris } from './favoris.service';

describe('Favoris', () => {
  const compte = signal<{ id: number } | null>({ id: 9001 });
  const ouvrir = () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: Session, useValue: { utilisateur: compte } }] });
    return TestBed.inject(Favoris);
  };
  beforeEach(() => { localStorage.removeItem('guidini-favoris-9001'); localStorage.removeItem('guidini-favoris-9002'); compte.set({ id: 9001 }); });

  it('conserve les favoris après un rechargement, puis les retire', () => {
    expect(ouvrir().basculer(4)).toBe(true);
    const f = ouvrir();
    expect([...f.ids()]).toEqual([4]);
    expect(f.basculer(4)).toBe(false);
    expect(ouvrir().ids().size).toBe(0);
  });

  it('sépare les comptes', () => {
    const f = ouvrir();
    f.basculer(4);
    compte.set({ id: 9002 });
    expect(f.ids().size).toBe(0);
    compte.set({ id: 9001 });
    expect([...f.ids()]).toEqual([4]);
  });
});
