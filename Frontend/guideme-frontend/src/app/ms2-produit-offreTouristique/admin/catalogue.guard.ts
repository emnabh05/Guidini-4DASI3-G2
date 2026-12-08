import { inject } from '@angular/core';
import { CanActivateFn } from '@angular/router';
import { Session } from '../../ms1-users/session';
import { CatalogueStore } from './catalogue.store';

/** Recharge le catalogue depuis MS2 avant d'afficher une page qui l'utilise. */
export const chargerCatalogue: CanActivateFn = async (_route, state) => {
  const store = inject(CatalogueStore);
  inject(Session).ouvrirEspace(state.url);
  await store.charger();
  return true;
};
