import { roleGuard, compteValideGuard } from '../../ms1-users/auth.guard';
import { Routes } from '@angular/router';
import { MissionsEtat } from './partage/missions-etat';

export const routesProfessionnelles: Routes = [
  {
    path: '',
    providers: [MissionsEtat],
    loadComponent: () => import('./espace-professionnel').then((m) => m.EspaceProfessionnel),
    children: [
      {
        // Sans compteValideGuard : le professionnel en attente doit pouvoir déposer ses documents ici.
        path: 'professionnel/profil',
        canActivate: [roleGuard('GUIDE','CHAUFFEUR')],
        title: 'Mon profil | Guidini Professionnel',
        loadComponent: () => import('../../ms1-users/profil/profil').then(m => m.Profil),
      },
      {
        path: 'professionnel/planning',
        canActivate: [roleGuard('GUIDE','CHAUFFEUR'), compteValideGuard],
        title: 'Mon planning | Guidini',
        loadComponent: () => import('./planning').then(m => m.Planning),
      },
      {
        path: 'professionnel',
        pathMatch: 'full',
        canActivate: [compteValideGuard],
        title: 'Accueil professionnel | Guidini',
        loadComponent: () => import('./accueil/accueil-professionnel').then((m) => m.AccueilProfessionnel),
      },
      {
        path: 'missions',
        canActivate: [roleGuard('GUIDE','CHAUFFEUR'), compteValideGuard],
        title: 'Mes missions | Guidini',
        loadComponent: () => import('./missions/missions-disponibles').then((m) => m.MissionsDisponibles),
      },
      {
        path: 'professionnel/offres',
        canActivate: [compteValideGuard],
        title: 'Mes offres de prestation | Guidini',
        loadComponent: () => import('./offres/offres-professionnelles').then((m) => m.OffresProfessionnelles),
      },
      {
        path: 'professionnel/invitations',
        canActivate: [compteValideGuard],
        title: 'Mes invitations | Guidini',
        loadComponent: () => import('./invitations/invitations-professionnelles').then((m) => m.InvitationsProfessionnelles),
      },
    ],
  },
];