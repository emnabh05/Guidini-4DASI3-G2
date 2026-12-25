import { Component, HostListener, inject, signal } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';
import { Session } from '../../ms1-users/session';
import { ClocheNotifications } from '../../ms7-complaints-notifications/cloche-notifications';

/** En-tête commun à toutes les pages de l'espace touriste. */
@Component({
  selector: 'app-touriste-nav',
  imports: [RouterLink, RouterLinkActive, ClocheNotifications],
  templateUrl: './touriste-nav.html',
  styleUrl: './touriste-nav.scss',
})
export class TouristeNav {
  private readonly session = inject(Session);
  menuOpen = signal(false);
  logout() { this.session.logout(); }
  @HostListener('document:click', ['$event']) onDoc(e: Event) {
    if (!(e.target as Element).closest('.um')) this.menuOpen.set(false);
  }

 
  /** Identité du compte connecté (jeton Keycloak). */
  get user() {
    const u = this.session.utilisateur();
    const nom = [u?.prenom, u?.nom].filter(Boolean).join(' ');
    return { name: nom || 'Mon compte', role: 'Touriste',
             avatar: this.session.photo() || '/touriste/avatar.jpg' };
  }

  readonly options: IsActiveMatchOptions = { paths: 'exact', queryParams: 'exact', matrixParams: 'ignored', fragment: 'ignored' };

  /** Activités, Circuits et Offres ouvrent le catalogue MS2 déjà filtré. `exact` : onglet surligné sur sa page. */
  nav: { label: string; link: string; query?: Record<string, string>; exact?: boolean; paths: string[] }[] = [
    { label: 'Accueil', link: '/touriste', exact: true, paths: ['M3 11l9-8 9 8', 'M5 10v11h5v-7h4v7h5V10'] },
    { label: 'Activités', link: '/touriste/catalogue', query: { type: 'ACTIVITE' }, exact: true, paths: ['M12 3L2 21h20z', 'M9 21l3-6 3 6'] },
    { label: 'Circuits', link: '/touriste/catalogue', query: { type: 'CIRCUIT' }, exact: true, paths: ['M6 4a2 2 0 100 4 2 2 0 000-4', 'M18 16a2 2 0 100 4 2 2 0 000-4', 'M6 8c0 6 12 2 12 8'] },
    { label: 'Offres', link: '/touriste/catalogue', query: { type: 'OFFRE' }, exact: true, paths: ['M3 12V4h8l10 10-8 8z', 'M7.5 8.5h.01'] },
    { label: 'Communauté', link: '/touriste', paths: ['M9 11a3 3 0 100-6 3 3 0 000 6', 'M3 20c0-5 12-5 12 0', 'M17 11a3 3 0 100-6', 'M18 14c3 .5 4 3 4 6'] },
  ];
}
