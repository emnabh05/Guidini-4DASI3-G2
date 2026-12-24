import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { Session } from '../../ms1-users/session';
import { CatalogueStore } from './catalogue.store';

/** Ouvre l'espace de l'utilisateur et, si demandé, recharge le catalogue depuis MS2. */
async function ouvrir(url: string, catalogue: boolean) {
  const store = inject(CatalogueStore);
  inject(Session).ouvrirEspace(url);
  if (catalogue) await store.charger();
  return true;
}

/** Recharge le catalogue depuis MS2 avant d'afficher une page qui l'utilise. */
export const chargerCatalogue: CanActivateFn = (_route, state) => ouvrir(state.url, true);

/**
 * Comme `chargerCatalogue`, sauf sur la liste /catalogue : elle interroge MS2 page par page
 * (GET …/recherche) et n'a pas besoin de télécharger tout le catalogue.
 */
export const chargerCatalogueSaufListe: CanActivateFn = (_route, state) =>
  ouvrir(state.url, !state.url.split(/[?#]/)[0].replace(/\/$/, '').endsWith('/catalogue'));
