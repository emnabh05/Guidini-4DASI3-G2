import { InjectionToken } from '@angular/core';

/** Libellé du propriétaire des produits créés par l'administration. */
export const ADMIN_PROPRIETAIRE = 'Administration Guidini';

/**
 * Qui utilise les pages du catalogue : les mêmes composants servent l'espace
 * administrateur (/admin/catalogue) et l'espace prestataire (/prestataire).
 * Fourni par la route parente (voir catalogue.routes.ts).
 */
export interface CatalogueContext {
  mode: 'admin' | 'prestataire';
  /** Préfixe des liens : '/admin/catalogue' ou '/prestataire'. */
  base: string;
  /** Propriétaire courant (en attendant l'identifiant MS1 fourni par l'authentification). */
  proprietaire: string;
}

export const CATALOGUE_CTX = new InjectionToken<CatalogueContext>('CATALOGUE_CTX');

export const CTX_ADMIN: CatalogueContext = { mode: 'admin', base: '/admin/catalogue', proprietaire: ADMIN_PROPRIETAIRE };
export const CTX_PRESTATAIRE: CatalogueContext = { mode: 'prestataire', base: '/prestataire', proprietaire: 'Agence Tunivoyages' };
