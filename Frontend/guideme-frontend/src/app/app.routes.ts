import { Routes } from '@angular/router';
import { Accueil } from './ms2-produit-offreTouristique/accueil/accueil';
import { SeConnecter } from './ms1-users/se-connecter/se-connecter';
import { Signup } from './ms1-users/signup/signup';
import { Touriste } from './espaces/touriste/touriste';
import { Prestataire } from './espaces/prestataire/prestataire';
import { SectionPage } from './ms2-produit-offreTouristique/sections/section-page';
import { CatalogueListe } from './ms2-produit-offreTouristique/visiteur/catalogue-liste/catalogue-liste';
import { ProduitFiche } from './ms2-produit-offreTouristique/visiteur/produit-fiche/produit-fiche';
import { OffreFiche } from './ms2-produit-offreTouristique/visiteur/offre-fiche/offre-fiche';
import { TouristeShell } from './espaces/touriste/touriste-shell';
import { chargerCatalogue, chargerCatalogueSaufListe } from './ms2-produit-offreTouristique/admin/catalogue.guard';
import { CATALOGUE_ROUTES } from './ms2-produit-offreTouristique/admin/catalogue.routes';
import { roleGuard } from './ms1-users/auth.guard';
import { ReservationTest } from './ms3-reservations-payments/reservation-test';
import { Communaute } from './ms6-posts/communaute/communaute';
import { MesReservations } from './ms3-reservations-payments/mes-reservations';

export const routes: Routes = [
  { path: '', component: Accueil, canActivate: [chargerCatalogue] },
  // Catalogue public (visiteur / touriste).
  { path: 'catalogue', component: CatalogueListe, canActivate: [chargerCatalogueSaufListe], title: 'Catalogue · Guidini' },
  { path: 'catalogue/produits/:id', component: ProduitFiche, canActivate: [chargerCatalogue], title: 'Produit · Guidini' },
  { path: 'catalogue/offres/:id', component: OffreFiche, canActivate: [chargerCatalogue], title: 'Offre · Guidini' },
  // Même catalogue, vu depuis l'espace touriste (en-tête touriste conservé).
  {
    path: 'touriste/catalogue',
    component: TouristeShell,
    canActivateChild: [chargerCatalogueSaufListe],
    children: [
      { path: '', component: CatalogueListe, title: 'Catalogue · Guidini' },
      { path: 'produits/:id', component: ProduitFiche, title: 'Produit · Guidini' },
      { path: 'offres/:id', component: OffreFiche, title: 'Offre · Guidini' },
    ],
  },
  {
    path: 'touriste/reservations',
    component: TouristeShell,
    children: [{ path: '', component: MesReservations, title: 'Mes réservations · Guidini' }],
  },
  {
    path: 'touriste/communaute',
    component: TouristeShell,
    children: [{ path: '', component: Communaute, title: 'Communauté · Guidini' }],
  },
  { path: 'login', component: SeConnecter },
  { path: 'register', component: Signup },
  { path: 'signup', component: Signup },
  { path: 'touriste', component: Touriste, canActivate: [chargerCatalogue] },
  { path: 'prestataire', component: Prestataire, canActivate: [chargerCatalogue] },
  {
    path: 'prestataire/hub',
    canActivate: [roleGuard('PRESTATAIRE')],
    data: { catalogue: true, hub: true },
    title: 'Professional Hub | Guidini',
    loadComponent: () => import('./ms4-missions-offers/espace-prestataire/gestion-missions').then(m => m.GestionMissions),
  },
  {
    path: 'prestataire/offres-pro',
    data: { catalogue: true },
    title: 'Offres professionnelles | Guidini',
    loadComponent: () => import('./ms4-missions-offers/espace-prestataire/gestion-missions').then((m) => m.GestionMissions),
  },
  {
    path: 'prestataire/missions',
    title: 'Gestion des missions | Guidini',
    loadComponent: () => import('./ms4-missions-offers/espace-prestataire/gestion-missions').then((m) => m.GestionMissions),
  },
  {
    path: '',
    loadChildren: () => import('./ms4-missions-offers/espace-professionnel/espace-professionnel.routes')
      .then((m) => m.routesProfessionnelles),
  },
  { path: 'admin', loadComponent: () => import('./espaces/admin/admin-dashboard-precedent/admin-dashboard').then((m) => m.AdminDashboard), canActivate: [roleGuard('ADMIN')] },
  { path: 'admin/historique', loadComponent: () => import('./ms1-users/admin-historique/admin-historique').then((m) => m.AdminHistorique), canActivate: [roleGuard('ADMIN')], title: 'Historique · Guidini' },
  { path: 'admin-legacy', loadComponent: () => import('./espaces/admin/admin-accueil/admin-accueil').then((m) => m.AdminAccueil), canActivate: [roleGuard('ADMIN')] },
  { path: 'reservation-test', component: ReservationTest },
  { path: 'communaute', component: Communaute },
  ...['the-camp', 'trips', 'accommodation', 'experiences', 'activities'].map((path) => ({ path, component: SectionPage, canActivate: [chargerCatalogue], data: { section: path } })),
  // Catalogue MS2 (/admin/catalogue/..., /prestataire/produits...) : après les accueils /admin et /prestataire.
  ...CATALOGUE_ROUTES,
  { path: '**', redirectTo: '' },
];
