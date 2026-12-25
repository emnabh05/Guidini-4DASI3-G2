import { ActivatedRouteSnapshot, BaseRouteReuseStrategy, Routes } from '@angular/router';
import { AdminShell } from './admin-shell/admin-shell';
import { PrestataireShell } from './prestataire-shell/prestataire-shell';
import { ProduitsListe } from './produits-liste/produits-liste';
import type { ProduitForm } from './produit-form/produit-form';
import { OffresListe } from './offres-liste/offres-liste';
import { chargerCatalogue } from './catalogue.guard';
import { inject } from '@angular/core';
import { Session } from '../../ms1-users/session';
import { CATALOGUE_CTX, CTX_ADMIN, ctxPrestataire } from './catalogue.context';

/** Demande confirmation avant de perdre une saisie, même en passant d'une création à l'autre (?categorie=). */
const gardeSaisie = {
  canDeactivate: [(page: ProduitForm) => page.peutQuitter()],
  runGuardsAndResolvers: 'paramsOrQueryParamsChange' as const,
};

/** Pages communes aux deux espaces (produits et offres). Les formulaires et la fiche ne sont téléchargés qu'à leur ouverture. */
const pagesCommunes = (titre: string): Routes => [
  { path: 'offres', component: OffresListe, title: `Offres · ${titre}` },
  { path: 'offres/nouvelle', loadComponent: () => import('./offre-form/offre-form').then((m) => m.OffreForm), data: { recreer: true }, title: `Nouvelle offre · ${titre}` },
  { path: 'offres/:id/modifier', loadComponent: () => import('./offre-form/offre-form').then((m) => m.OffreForm), data: { recreer: true }, title: `Offre · ${titre}` },
  { path: 'produits/nouveau', loadComponent: () => import('./produit-form/produit-form').then((m) => m.ProduitForm), ...gardeSaisie, data: { recreer: true }, title: `Nouveau produit · ${titre}` },
  { path: 'produits/:id', loadComponent: () => import('./produit-detail/produit-detail').then((m) => m.ProduitDetail), title: `Détails du produit · ${titre}` },
  { path: 'produits/:id/modifier', loadComponent: () => import('./produit-form/produit-form').then((m) => m.ProduitForm), ...gardeSaisie, data: { recreer: true }, title: `Modifier le produit · ${titre}` },
];

export const CATALOGUE_ROUTES: Routes = [
  // Espace administrateur : /admin/catalogue/...
  {
    path: 'admin/catalogue',
    component: AdminShell,
    canActivateChild: [chargerCatalogue],
    providers: [{ provide: CATALOGUE_CTX, useValue: CTX_ADMIN }],
    children: [
      { path: '', redirectTo: 'activites', pathMatch: 'full' },
      { path: 'activites', component: ProduitsListe, data: { categorie: 'ACTIVITE' }, title: 'Activités · Guidini Admin' },
      { path: 'circuits', component: ProduitsListe, data: { categorie: 'CIRCUIT' }, title: 'Circuits · Guidini Admin' },
      { path: 'calendrier', loadComponent: () => import('../../espaces/admin/calendrier/calendrier').then((m) => m.Calendrier), title: 'Calendrier · Guidini Admin' },
      ...pagesCommunes('Guidini Admin'),
    ],
  },
  // Espace prestataire : /prestataire/produits, /prestataire/offres... (l'accueil /prestataire reste la page existante)
  {
    path: 'prestataire',
    component: PrestataireShell,
    canActivateChild: [chargerCatalogue],
    providers: [{ provide: CATALOGUE_CTX, useFactory: () => ctxPrestataire(inject(Session)) }],
    children: [
      { path: 'produits', component: ProduitsListe, title: 'Mes produits · Guidini Prestataire' },
      ...pagesCommunes('Guidini Prestataire'),
    ],
  },
];

/**
 * Les formulaires lisent l'id et ?categorie= une seule fois : on les recrée quand ces
 * paramètres changent (ex. « Nouvelle activité » → « Nouveau circuit »). Les autres routes
 * gardent le comportement par défaut d'Angular.
 */
export class CatalogueReuseStrategy extends BaseRouteReuseStrategy {
  override shouldReuseRoute(future: ActivatedRouteSnapshot, curr: ActivatedRouteSnapshot): boolean {
    if (future.routeConfig !== curr.routeConfig) return false;
    if (!future.data['recreer']) return true;
    return JSON.stringify(future.params) === JSON.stringify(curr.params) && JSON.stringify(future.queryParams) === JSON.stringify(curr.queryParams);
  }
}
