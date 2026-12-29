import { Signal, computed, linkedSignal } from '@angular/core';

/** Nombre de lignes par page dans les tableaux admin et prestataire. */
export const LIGNES_PAR_PAGE = 5;

/** Numéros affichés : la première page, la page courante et ses voisines, la dernière ; `null` = « … ». */
export function numerosDePage(total: number, courante: number): (number | null)[] {
  const garde = new Set([0, total - 1, courante - 1, courante, courante + 1].filter((n) => n >= 0 && n < total));
  const liste: (number | null)[] = [];
  let precedent = -1;
  for (const n of [...garde].sort((a, b) => a - b)) {
    if (n - precedent > 1) liste.push(null);
    liste.push(n);
    precedent = n;
  }
  return liste;
}

/**
 * Découpe une liste déjà chargée en pages (la première page est 0).
 * - `criteres` lit la recherche, les filtres et le tri : dès que l'un change, on revient à la première page.
 * - Si la dernière page se vide (suppression…), on affiche la nouvelle dernière page.
 */
export function paginer<T>(liste: Signal<T[]>, criteres: () => unknown, taille = LIGNES_PAR_PAGE) {
  const demandee = linkedSignal({ source: criteres, computation: () => 0 });
  const pages = computed(() => Math.max(1, Math.ceil(liste().length / taille)));
  const page = computed(() => Math.min(demandee(), pages() - 1));
  return {
    page,
    pages,
    taille,
    total: computed(() => liste().length),
    lignes: computed(() => liste().slice(page() * taille, (page() + 1) * taille)),
    aller: (n: number) => demandee.set(Math.max(0, Math.min(n, pages() - 1))),
  };
}

export type Pagination = Omit<ReturnType<typeof paginer>, 'lignes'>;
