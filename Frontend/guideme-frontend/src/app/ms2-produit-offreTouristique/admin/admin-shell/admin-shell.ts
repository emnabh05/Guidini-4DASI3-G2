import { Component, HostListener, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient } from '@angular/common/http';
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

/** Mise en page de l'espace administrateur (même design que le tableau de bord) : barre latérale + barre du haut. */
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
  private readonly http = inject(HttpClient);
  readonly store = inject(CatalogueStore);
  readonly nomAdmin = computed(() => [this.session.utilisateur()?.prenom, this.session.utilisateur()?.nom].filter(Boolean).join(' ') || 'Admin');

  catalogueOuvert = signal(true);
  menuMobile = signal(false);
  menuOpen = signal(false);
  photoProfil = signal<string | null>(null);

  nav: NavItem[] = [
    { label: 'Tableau de bord', link: '/admin', icon: ['M3 11l9-8 9 8', 'M5 10v11h5v-7h4v7h5V10'] },
    { label: 'Utilisateurs', link: '/admin/utilisateurs', icon: ['M9 11a4 4 0 100-8 4 4 0 000 8', 'M2 21c0-8 14-8 14 0', 'M17 4a4 4 0 010 7', 'M18 15c3 1 4 3 4 6'] },
    {
      label: 'Produits & Activités', link: '/admin/catalogue', icon: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5M12 12v9'],
      sub: [
        { label: 'Activité', link: '/admin/catalogue/activites' },
        { label: 'Circuit', link: '/admin/catalogue/circuits' },
        { label: 'Offre touristique', link: '/admin/catalogue/offres' },
        { label: 'Calendrier', link: '/admin/catalogue/calendrier', externe: AGENDA_GOOGLE },
      ],
    },
    { label: 'Offres', link: '/admin', icon: ['M3 12V4h8l10 10-8 8z', 'M7.5 8.5h.01'] },
    { label: 'Missions', link: '/admin', icon: ['M3 8h18v12H3z', 'M8 8V5h8v3', 'M3 13h18'] },
    { label: 'Réservations', link: '/admin', icon: ['M3 5h18v16H3z', 'M3 10h18M8 3v4M16 3v4'] },
    { label: 'Réclamations', link: '/admin', icon: ['M12 3L2 21h20z', 'M12 10v5M12 18h.01'] },
    { label: 'Statistiques', link: '/admin', icon: ['M4 20V14M4 20h16M9 20V9M14 20V5M19 20V11'] },
    {
      label: 'Paramètres', link: '/admin',
      icon: [
        'M12 15a3 3 0 100-6 3 3 0 000 6z',
        'M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z',
      ],
    },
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

    // Photo de profil de l'administrateur connecté (MS1).
    this.http.get<{ idUtilisateur: number }>('/api/utilisateurs/moi').subscribe({
      next: (moi) => this.http.get<{ photo: string | null }>(`/api/utilisateurs/${moi.idUtilisateur}/photo`).subscribe({
        next: (r) => this.photoProfil.set(r.photo),
        error: () => this.photoProfil.set(null),
      }),
      error: () => this.photoProfil.set(null),
    });
  }

  /** Les entrées sans page dédiée (liens provisoires vers /admin) ne sont jamais « actives ». */
  actif(n: NavItem): boolean {
    const chemin = this.url().split('?')[0];
    if (n.label === 'Tableau de bord') return chemin === '/admin';
    if (n.label === 'Utilisateurs') return chemin.startsWith('/admin/utilisateurs');
    return false;
  }

  rechercher(texte: string) {
    void this.router.navigate(['/admin/utilisateurs'], { queryParams: { q: texte.trim() || null } });
  }

  @HostListener('document:click', ['$event'])
  onDoc(e: Event) {
    if (!(e.target as Element).closest('.adm-um')) this.menuOpen.set(false);
  }

  logout() {
    this.session.logout();
  }
}