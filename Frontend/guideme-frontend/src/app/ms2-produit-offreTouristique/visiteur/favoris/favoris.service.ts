import { Injectable, computed, inject, linkedSignal } from '@angular/core';
import { Session } from '../../../ms1-users/session';

const lire = (cle: string | null): ReadonlySet<number> => {
  try {
    const ids = cle ? JSON.parse(localStorage.getItem(cle) ?? '[]') : [];
    return new Set(Array.isArray(ids) ? ids : []);
  } catch {
    return new Set();
  }
};

/** Produits favoris du compte connecté, conservés dans ce navigateur (une liste par compte). */
@Injectable({ providedIn: 'root' })
export class Favoris {
  private readonly session = inject(Session);
  private readonly cle = computed(() => {
    const id = this.session.utilisateur()?.id;
    return id ? `guidini-favoris-${id}` : null;
  });
  readonly ids = linkedSignal(() => lire(this.cle()));

  /** Ajoute ou retire un produit ; `true` s'il vient d'être ajouté. */
  basculer(id: number): boolean {
    const ids = new Set(this.ids());
    const ajout = !ids.delete(id);
    if (ajout) ids.add(id);
    this.ids.set(ids);
    const cle = this.cle();
    try {
      if (cle) localStorage.setItem(cle, JSON.stringify([...ids]));
    } catch { /* Stockage refusé : favoris gardés en mémoire. */ }
    return ajout;
  }
}
