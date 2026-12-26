import { Component, HostListener, computed, inject, input, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Session } from '../../ms1-users/session';
import { nomProprietaire } from '../../ms2-produit-offreTouristique/admin/catalogue.context';
import { ClocheNotifications } from '../../ms7-complaints-notifications/cloche-notifications';

/** Barre unique de l'espace prestataire : toute page /prestataire/... doit utiliser celle-ci. */
@Component({
  selector: 'app-navbar-prestataire',
  imports: [NgTemplateOutlet, RouterLink, RouterLinkActive, ClocheNotifications],
  templateUrl: './navbar-prestataire.html',
  styleUrl: './navbar-prestataire.scss',
})
export class NavbarPrestataire {
  private readonly session = inject(Session);
  readonly connecte = this.session.token.asReadonly();
  readonly aCorriger = input<number>();
  readonly menuOpen = signal(false);
  /** Même nom sur toutes les pages : celui du compte connecté. */
  readonly agency = computed(() => nomProprietaire(this.session.utilisateur()?.id) ?? 'Compte prestataire');

  logout(): void {
    this.session.logout();
  }

  @HostListener('document:click', ['$event'])
  fermerMenu(event: Event): void {
    if (event.target instanceof Element && !event.target.closest('.um')) this.menuOpen.set(false);
  }

  readonly nav: { label: string; route?: string; exact?: boolean; paths: string[] }[] = [
    { label: 'Accueil', route: '/prestataire', exact: true, paths: ['M3 11l9-8 9 8', 'M5 10v11h5v-7h4v7h5V10'] },
    { label: 'Mes Produits', route: '/prestataire/produits', paths: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5M12 12v9'] },
    { label: 'Offre touristique', route: '/prestataire/offres', paths: ['M3 12V4h8l10 10-8 8z', 'M7.5 8.5h.01'] },
    { label: 'Mes Missions', route: '/prestataire/missions', paths: ['M3 8h18v12H3z', 'M8 8V5h8v3', 'M3 13h18'] },
    { label: 'Professional Hub', route: '/prestataire/hub', paths: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M3 12h18M12 3Q4 12 12 21Q20 12 12 3'] },
    { label: 'Offres pro', route: '/prestataire/offres-pro', paths: ['M15 21v-2a5 5 0 0 0-5-5H7a5 5 0 0 0-5 5v2', 'M12 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0M16 4a3.5 3.5 0 0 1 0 7M18 14a5 5 0 0 1 4 5v2'] },
    { label: 'Réservations', route: '/prestataire/reservations', paths: ['M3 5h18v16H3z', 'M3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2M7 18h2M11 18h2'] },
    { label: 'Conflits', route: '/prestataire/conflits', paths: ['M12 3L2 21h20z', 'M12 10v5M12 18h.01'] },
    // Aucune page Revenus pour l'instant : affiché sans lien.
    { label: 'Revenus', paths: ['M4 20V14M4 20h16M9 20V9M14 20V5M19 20V11'] },
  ];
}
