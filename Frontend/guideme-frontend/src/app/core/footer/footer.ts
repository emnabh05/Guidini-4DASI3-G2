import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  templateUrl: './footer.html',
  styleUrl: './footer.scss',
})
export class Footer {
  year = new Date().getFullYear();
  /** Uniquement des pages qui existent. Les pages « touriste » demandent la connexion puis reviennent au bon endroit. */
  readonly cols: { title: string; links: { label: string; lien: string; type?: string }[] }[] = [
    { title: 'Explorer', links: [
      { label: 'Activités', lien: '/catalogue', type: 'ACTIVITE' }, { label: 'Circuits', lien: '/catalogue', type: 'CIRCUIT' },
      { label: 'Offres', lien: '/catalogue', type: 'OFFRE' }, { label: 'Hébergements', lien: '/accommodation' }] },
    { title: 'Guidini', links: [
      { label: 'À propos', lien: '/the-camp' }, { label: 'Communauté', lien: '/communaute' }, { label: 'Créer un compte', lien: '/register' }] },
    { title: 'Mon voyage', links: [
      { label: 'Mes réservations', lien: '/touriste/reservations' }, { label: 'Mes favoris', lien: '/touriste/favoris' },
      { label: 'Déposer une réclamation', lien: '/touriste/reclamations/nouvelle' }] },
  ];
}
