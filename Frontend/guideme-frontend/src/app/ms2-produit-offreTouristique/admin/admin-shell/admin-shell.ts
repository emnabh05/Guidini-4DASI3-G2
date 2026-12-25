import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd } from '@angular/router';
import { AGENDA_GOOGLE } from '../agenda-google';
import { Session } from '../../../ms1-users/session';
import { CatalogueStore } from '../catalogue.store';
import { ClocheNotifications } from '../../../ms7-complaints-notifications/cloche-notifications';

interface NavItem {
  label: string;
  link: string;
  icon: string[];
  sub?: { label: string; link: string; externe?: string }[];
}

/** Mise en page de l'espace administrateur du catalogue (MS2) : barre latérale + barre du haut. */
@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ClocheNotifications],
  templateUrl: './admin-shell.html',
  styleUrl: './admin-shell.scss',
  encapsulation: ViewEncapsulation.None,
})
export class AdminShell {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  readonly store = inject(CatalogueStore);
  readonly nomAdmin = computed(() => [this.session.utilisateur()?.prenom, this.session.utilisateur()?.nom].filter(Boolean).join(' ') || 'Admin');

  catalogueOuvert = signal(true);
  menuMobile = signal(false);

  nav: NavItem[] = [
    { label: 'Tableau de bord', link: '/admin', icon: ['M3 11l9-8 9 8', 'M5 10v11h5v-7h4v7h5V10'] },
    { label: 'Utilisateurs', link: '/admin', icon: ['M9 11a4 4 0 100-8 4 4 0 000 8', 'M2 21c0-8 14-8 14 0', 'M17 4a4 4 0 010 7', 'M18 15c3 1 4 3 4 6'] },
    {
      label: 'Produits & Activités', link: '/admin/catalogue', icon: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5M12 12v9'],
      sub: [
        { label: 'Activité', link: '/admin/catalogue/activites' },
        { label: 'Circuit', link: '/admin/catalogue/circuits' },
        { label: 'Offre touristique', link: '/admin/catalogue/offres' },
        { label: 'Calendrier', link: '/admin/catalogue/calendrier', externe: AGENDA_GOOGLE },
      ],
    },
    { label: 'Missions', link: '/admin', icon: ['M3 8h18v12H3z', 'M8 8V5h8v3', 'M3 13h18'] },
    { label: 'Réservations', link: '/admin', icon: ['M3 5h18v16H3z', 'M3 10h18M8 3v4M16 3v4'] },
    { label: 'Réclamations', link: '/admin/reclamations', icon: ['M12 3L2 21h20z', 'M12 10v5M12 18h.01'] },
  ];

  private readonly url = signal(this.router.url);
  readonly dansCatalogue = computed(() => this.url().startsWith('/admin/catalogue'));

  constructor() {
    this.router.events.pipe(takeUntilDestroyed()).subscribe((e) => {
      if (e instanceof NavigationEnd) {
        this.url.set(e.urlAfterRedirects);
        this.menuMobile.set(false);
      }
    });
  }

  logout() {
    this.session.logout();
  }
}
