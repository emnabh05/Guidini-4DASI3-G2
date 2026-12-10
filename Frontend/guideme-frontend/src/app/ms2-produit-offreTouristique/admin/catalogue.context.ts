import { InjectionToken } from '@angular/core';
import { NOMS, Session } from '../../ms1-users/session';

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
/** Nom affiché pour un identifiant de propriétaire MS1. */
export const nomProprietaire = (id?: number) => (id ? NOMS[id] ?? `Prestataire n°${id}` : undefined);

/** Espace prestataire : le propriétaire courant est l'utilisateur connecté (id du jeton MS1). */
export const ctxPrestataire = (session: Session): CatalogueContext => ({
  mode: 'prestataire',
  base: '/prestataire',
  get proprietaire() {
    return nomProprietaire(session.utilisateur()?.id) ?? '';
  },
});
