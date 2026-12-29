import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { PaginationTableau } from './pagination';
import { numerosDePage, paginer } from './paginer';

const nombres = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

describe('paginer', () => {
  it('découpe la liste en pages de 5', () => {
    const p = paginer(signal(nombres(13)), () => null);
    expect(p.pages()).toBe(3);
    expect(p.lignes()).toEqual(nombres(5));
    p.aller(2);
    expect(p.lignes()).toEqual([11, 12, 13]);
  });

  it('revient à la première page quand un critère change', () => {
    const recherche = signal('');
    const p = paginer(signal(nombres(30)), () => [recherche()]);
    p.aller(2);
    expect(p.page()).toBe(2);
    recherche.set('douz');
    expect(p.page()).toBe(0);
  });

  it('garde la page quand la liste est rechargée, et recule si la dernière page se vide', () => {
    const liste = signal(nombres(11));
    const p = paginer(liste, () => null);
    p.aller(2);
    liste.set(nombres(12));
    expect(p.page()).toBe(2);
    liste.set(nombres(10));
    expect(p.page()).toBe(1);
    expect(p.lignes().length).toBe(5);
  });

  it('refuse une page hors limites et accepte une liste vide', () => {
    const p = paginer(signal<number[]>([]), () => null);
    p.aller(5);
    expect([p.page(), p.pages(), p.lignes().length]).toEqual([0, 1, 0]);
  });
});

describe('numerosDePage', () => {
  it('remplace les pages éloignées par « … »', () => {
    expect(numerosDePage(3, 1)).toEqual([0, 1, 2]);
    expect(numerosDePage(10, 5)).toEqual([0, null, 4, 5, 6, null, 9]);
  });
});

describe('PaginationTableau', () => {
  const afficher = (n: number) => {
    const etat = paginer(signal(nombres(n)), () => null);
    const f = TestBed.createComponent(PaginationTableau);
    f.componentRef.setInput('etat', etat);
    f.detectChanges();
    return { f, etat, el: f.nativeElement as HTMLElement };
  };

  it('reste visible sur une seule page, avec « Précédent » et « Suivant » désactivés', () => {
    const { el } = afficher(2);
    expect(el.querySelector('.plage')?.textContent).toBe('1–2 sur 2');
    expect(el.querySelectorAll('button:disabled').length).toBe(2);
  });

  it('disparaît quand la liste est vide', () => {
    expect(afficher(0).el.querySelector('nav')).toBeNull();
  });

  it('« Suivant » passe à la page suivante et met à jour la plage', () => {
    const { f, etat, el } = afficher(7);
    expect(el.querySelector('.plage')?.textContent).toBe('1–5 sur 7');
    el.querySelector<HTMLButtonElement>('[aria-label="Page suivante"]')!.click();
    f.detectChanges();
    expect(etat.page()).toBe(1);
    expect(el.querySelector('.plage')?.textContent).toBe('6–7 sur 7');
    expect(el.querySelector<HTMLButtonElement>('[aria-label="Page suivante"]')!.disabled).toBe(true);
  });
});
