import { inject } from '@angular/core';
import { Routes } from '@angular/router';
import { Accueil } from './ms2-produit-offreTouristique/accueil/accueil';
import { Touriste } from './espaces/touriste/touriste';
import { AdminShell } from './ms2-produit-offreTouristique/admin/admin-shell/admin-shell';
import { AdminReclamations } from './ms7-complaints-notifications/admin-reclamations';
import { AdminReclamation } from './ms7-complaints-notifications/admin-reclamation';
import { ListeConflits } from './ms7-complaints-notifications/liste-conflits';
import { NouveauConflit } from './ms7-complaints-notifications/nouveau-conflit';
import { DetailConflit } from './ms7-complaints-notifications/detail-conflit';
import { MesReclamations } from './ms7-complaints-notifications/mes-reclamations';
import { FormulaireReclamation } from './ms7-complaints-notifications/formulaire-reclamation';
import { DetailReclamation } from './ms7-complaints-notifications/detail-reclamation';
import { Prestataire } from './espaces/prestataire/prestataire';
import { SectionPage } from './ms2-produit-offreTouristique/sections/section-page';
import { CatalogueListe } from './ms2-produit-offreTouristique/visiteur/catalogue-liste/catalogue-liste';
import { TouristeShell } from './espaces/touriste/touriste-shell';
import { chargerCatalogue, chargerCatalogueSaufListe } from './ms2-produit-offreTouristique/admin/catalogue.guard';
import { CATALOGUE_ROUTES } from './ms2-produit-offreTouristique/admin/catalogue.routes';
import { CATALOGUE_CTX, ctxPrestataire } from './ms2-produit-offreTouristique/admin/catalogue.context';
import { compteValideGuard, profilEspace, roleGuard } from './ms1-users/auth.guard';
import { Session } from './ms1-users/session';
import { Communaute } from './ms6-posts/communaute/communaute';
import { MesReservations } from './ms3-reservations-payments/mes-reservations';
import { ReservationTest } from './ms3-reservations-payments/reservation-test';

export const routes: Routes = [
  { path: '', component: Accueil, canActivate: [chargerCatalogue] },
  { path: 'billet/:jeton', loadComponent: () => import('./ms3-reservations-payments/billet-public').then((m) => m.BilletPublic), title: 'Billet Guidini' },
  // Catalogue public (visiteur / touriste).
  { path: 'catalogue', component: CatalogueListe, canActivate: [chargerCatalogueSaufListe], title: 'Catalogue · Guidini' },
  { path: 'catalogue/produits/:id', loadComponent: () => import('./ms2-produit-offreTouristique/visiteur/produit-fiche/produit-fiche').then((m) => m.ProduitFiche), canActivate: [chargerCatalogue], title: 'Produit · Guidini' },
  { path: 'catalogue/offres/:id', loadComponent: () => import('./ms2-produit-offreTouristique/visiteur/offre-fiche/offre-fiche').then((m) => m.OffreFiche), canActivate: [chargerCatalogue], title: 'Offre · Guidini' },
  // Même catalogue, vu depuis l'espace touriste (en-tête touriste conservé).
  {
    path: 'touriste/catalogue',
    component: TouristeShell,
    canActivate: [roleGuard('TOURISTE')],
    canActivateChild: [chargerCatalogueSaufListe],
    children: [
      { path: '', component: CatalogueListe, title: 'Catalogue · Guidini' },
      { path: 'produits/:id', loadComponent: () => import('./ms2-produit-offreTouristique/visiteur/produit-fiche/produit-fiche').then((m) => m.ProduitFiche), title: 'Produit · Guidini' },
      { path: 'offres/:id', loadComponent: () => import('./ms2-produit-offreTouristique/visiteur/offre-fiche/offre-fiche').then((m) => m.OffreFiche), title: 'Offre · Guidini' },
    ],
  },
  {
    path: 'touriste/favoris',
    component: TouristeShell,
    canActivate: [roleGuard('TOURISTE')],
    canActivateChild: [chargerCatalogue],
    children: [{ path: '', loadComponent: () => import('./ms2-produit-offreTouristique/visiteur/favoris/mes-favoris').then((m) => m.MesFavoris), title: 'Mes favoris · Guidini' }],
  },
  {
    path: 'touriste/profil',
    component: TouristeShell,
    canActivate: [roleGuard('TOURISTE')],
    children: [{ path: '', loadComponent: () => import('./ms1-users/profil/profil').then((m) => m.Profil), title: 'Mon profil · Guidini' }],
  },
  {
    path: 'touriste/reservations',
    component: TouristeShell,
    canActivate: [roleGuard('TOURISTE')],
    children: [{ path: '', loadComponent: () => import('./ms3-reservations-payments/mes-reservations').then((m) => m.MesReservations), title: 'Mes réservations · Guidini' }],
  },
  {
    path: 'touriste/reservation/:produitId',
    component: TouristeShell,
    canActivate: [roleGuard('TOURISTE')],
    canActivateChild: [chargerCatalogue],
    children: [{ path: '', loadComponent: () => import('./ms3-reservations-payments/reservation-page').then((m) => m.ReservationPage), title: 'Réservation · Guidini' }],
  },
  {
    path: 'touriste/paiement/:reservationId',
    component: TouristeShell,
    canActivate: [roleGuard('TOURISTE')],
    children: [{ path: '', loadComponent: () => import('./ms3-reservations-payments/paiement-page').then((m) => m.PaiementPage), title: 'Paiement · Guidini' }],
  },
  {
    path: 'touriste/reclamations',
    component: TouristeShell,
    canActivate: [roleGuard('TOURISTE')],
    children: [
      { path: '', component: MesReclamations, title: 'Mes réclamations · Guidini' },
      { path: 'nouvelle', component: FormulaireReclamation, title: 'Déposer une réclamation · Guidini' },
      { path: ':id', component: DetailReclamation, title: 'Réclamation · Guidini' },
      { path: ':id/modifier', component: FormulaireReclamation, title: 'Modifier la réclamation · Guidini' },
    ],
  },
  {
    path: 'touriste/communaute',
    component: TouristeShell,
    canActivate: [roleGuard('TOURISTE')],
    children: [{ path: '', component: Communaute, title: 'Communauté · Guidini' }],
  },
  { path: 'login', loadComponent: () => import('./ms1-users/se-connecter/se-connecter').then((m) => m.SeConnecter) },
  { path: 'register', loadComponent: () => import('./ms1-users/signup/signup').then(m => m.Signup) },
  { path: 'signup', loadComponent: () => import('./ms1-users/signup/signup').then(m => m.Signup) },
  { path: 'prestataire/reservations', loadComponent: () => import('./espaces/prestataire/prestataire-reservations').then((m) => m.PrestataireReservations), canActivate: [roleGuard('PRESTATAIRE'), compteValideGuard], title: 'Réservations agence · Guidini' },
  { path: 'touriste', component: Touriste, canActivate: [roleGuard('TOURISTE'), chargerCatalogue] },
  { path: 'prestataire', component: Prestataire, canActivate: [roleGuard('PRESTATAIRE'), compteValideGuard, chargerCatalogue] },
  { path: 'reservation-test', component: ReservationTest },
  {
    path: 'prestataire/hub',
    canActivate: [roleGuard('PRESTATAIRE'), compteValideGuard],
    data: { catalogue: true, hub: true },
    title: 'Professional Hub | Guidini',
    loadComponent: () => import('./ms4-missions-offers/espace-prestataire/gestion-missions').then(m => m.GestionMissions),
  },
  {
    path: 'prestataire/offres-pro',
    canActivate: [roleGuard('PRESTATAIRE'), compteValideGuard],
    data: { catalogue: true },
    title: 'Offres professionnelles | Guidini',
    loadComponent: () => import('./ms4-missions-offers/espace-prestataire/gestion-missions').then((m) => m.GestionMissions),
  },
  {
    path: 'prestataire/missions',
    canActivate: [roleGuard('PRESTATAIRE'), compteValideGuard],
    title: 'Gestion des missions | Guidini',
    loadComponent: () => import('./ms4-missions-offers/espace-prestataire/gestion-missions').then((m) => m.GestionMissions),
  },
  {
    path: '',
    loadChildren: () => import('./ms4-missions-offers/espace-professionnel/espace-professionnel.routes')
      .then((m) => m.routesProfessionnelles),
  },
  { path: 'admin', loadComponent: () => import('./espaces/admin/admin-dashboard-precedent/admin-dashboard').then((m) => m.AdminDashboard), canActivate: [roleGuard('ADMIN')] },
  { path: 'admin/historique', redirectTo: 'admin/utilisateurs' },
  {
    path: 'admin/utilisateurs',
    component: AdminShell,
    canActivate: [roleGuard('ADMIN')],
    children: [{ path: '', loadComponent: () => import('./ms1-users/admin-historique/admin-historique').then((m) => m.AdminHistorique), title: 'Utilisateurs · Guidini Admin' }],
  },
  {
    path: 'admin/reservations',
    component: AdminShell,
    canActivate: [roleGuard('ADMIN')],
    canActivateChild: [chargerCatalogue],
    children: [{ path: '', loadComponent: () => import('./espaces/admin/reservations/admin-reservations').then((m) => m.AdminReservations), title: 'Réservations · Guidini Admin' }],
  },
  { path: 'admin-legacy', loadComponent: () => import('./espaces/admin/admin-accueil/admin-accueil').then((m) => m.AdminAccueil), canActivate: [roleGuard('ADMIN')] },
  {
    path: 'admin/reclamations',
    component: AdminShell,
    canActivate: [roleGuard('ADMIN')],
    children: [
      { path: '', component: AdminReclamations, title: 'Réclamations · Guidini Admin' },
      { path: ':id', component: AdminReclamation, title: 'Réclamation · Guidini Admin' },
    ],
  },
  {
    path: 'admin/conflits',
    component: AdminShell,
    canActivate: [roleGuard('ADMIN')],
    children: [
      { path: '', component: ListeConflits, data: { base: '/admin' }, title: 'Conflits · Guidini Admin' },
      { path: ':id', component: DetailConflit, data: { base: '/admin' }, title: 'Conflit · Guidini Admin' },
    ],
  },
  {
    path: 'touriste/conflits',
    component: TouristeShell,
    canActivate: [roleGuard('TOURISTE')],
    children: [
      { path: 'nouveau', component: NouveauConflit, data: { base: '/touriste' }, title: 'Ouvrir un conflit · Guidini' },
      { path: ':id', component: DetailConflit, data: { base: '/touriste' }, title: 'Conflit · Guidini' },
    ],
  },
  {
    path: 'prestataire/conflits',
    loadComponent: () => import('./ms2-produit-offreTouristique/admin/prestataire-shell/prestataire-shell').then((m) => m.PrestataireShell),
    canActivate: [roleGuard('PRESTATAIRE'), compteValideGuard],
    providers: [{ provide: CATALOGUE_CTX, useFactory: () => ctxPrestataire(inject(Session)) }],
    children: [
      { path: '', component: ListeConflits, data: { base: '/prestataire' }, title: 'Mes conflits · Guidini' },
      { path: 'nouveau', component: NouveauConflit, data: { base: '/prestataire' }, title: 'Ouvrir un conflit · Guidini' },
      { path: ':id', component: DetailConflit, data: { base: '/prestataire' }, title: 'Conflit · Guidini' },
    ],
  },
  {
    // Sans compteValideGuard : le prestataire en attente doit pouvoir déposer ses documents ici.
    path: 'prestataire/profil',
    loadComponent: () => import('./ms2-produit-offreTouristique/admin/prestataire-shell/prestataire-shell').then((m) => m.PrestataireShell),
    canActivate: [roleGuard('PRESTATAIRE')],
    providers: [{ provide: CATALOGUE_CTX, useFactory: () => ctxPrestataire(inject(Session)) }],
    children: [{ path: '', loadComponent: () => import('./ms1-users/profil/profil').then((m) => m.Profil), title: 'Mon profil · Guidini Prestataire' }],
  },
  ...[
    { path: 'missions', title: 'Mes missions', catalogue: false, hub: false },
    { path: 'hub', title: 'Professional Hub', catalogue: true, hub: true },
    { path: 'offres-pro', title: 'Offres pro', catalogue: true, hub: false },
  ].map(({ path, title, catalogue, hub }) => ({
    path: 'admin/' + path,
    component: AdminShell,
    canActivate: [roleGuard('ADMIN')],
    children: [{
      path: '', title: title + ' · Guidini Admin',
      data: { administration: true, catalogue, hub },
      loadComponent: () => import('./ms4-missions-offers/espace-prestataire/gestion-missions').then(m => m.GestionMissions),
    }],
  })),
  {
    path: 'admin/toutes-missions',
    component: AdminShell,
    canActivate: [roleGuard('ADMIN')],
    children: [{ path: '', title: 'Toutes les missions · Guidini Admin', data: { administration: true },
      loadComponent: () => import('./ms4-missions-offers/toutes-missions').then(m => m.ToutesMissions) }],
  },
  {
    path: 'admin/profil',
    component: AdminShell,
    canActivate: [roleGuard('ADMIN')],
    children: [{ path: '', loadComponent: () => import('./ms1-users/profil/profil').then((m) => m.Profil), title: 'Mon profil · Guidini Admin' }],
  },
  { path: 'communaute', component: Communaute },
  ...['the-camp', 'trips', 'accommodation', 'experiences', 'activities'].map((path) => ({ path, component: SectionPage, canActivate: [chargerCatalogue], data: { section: path } })),
    { path: 'profil', loadComponent: () => import('./ms1-users/profil/profil').then(m => m.Profil), canActivate: [roleGuard('TOURISTE', 'PRESTATAIRE', 'GUIDE', 'CHAUFFEUR', 'ADMIN'), profilEspace], title: 'Mon profil · Guidini' },
  // Catalogue MS2 (/admin/catalogue/..., /prestataire/produits...) : après les accueils /admin et /prestataire.
  ...CATALOGUE_ROUTES,
  { path: 'compte-en-attente', loadComponent: () => import('./ms1-users/compte-en-attente/compte-en-attente').then((m) => m.CompteEnAttente), title: 'Compte en attente · Guidini' },
  { path: '**', redirectTo: '' },
];
