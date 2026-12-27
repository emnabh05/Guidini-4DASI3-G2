import { Component, HostListener, inject, signal } from '@angular/core';
import { IsActiveMatchOptions, RouterLink, RouterLinkActive } from '@angular/router';
import { Session } from '../../ms1-users/session';
import { Recommandations } from '../../ms5-ai-recommendations/recommandations';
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
  private readonly recommandations = inject(Recommandations);
  menuOpen = signal(false);
  mesInterets() {
    this.menuOpen.set(false);
    this.recommandations.demandeChoix.update((n) => n + 1);
  }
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

  /** Produits (activités et circuits) et Offres ouvrent le catalogue MS2 déjà filtré. `exact` : onglet surligné sur sa page. */
  nav: { label: string; link: string; query?: Record<string, string>; exact?: boolean; paths: string[] }[] = [
    { label: 'Accueil', link: '/touriste', exact: true, paths: ['M3 11l9-8 9 8', 'M5 10v11h5v-7h4v7h5V10'] },
    { label: 'Produits', link: '/touriste/catalogue', query: { type: 'PRODUIT' }, exact: true, paths: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5M12 12v9'] },
    { label: 'Offres', link: '/touriste/catalogue', query: { type: 'OFFRE' }, exact: true, paths: ['M3 12V4h8l10 10-8 8z', 'M7.5 8.5h.01'] },
    { label: 'Communauté', link: '/touriste/communaute', exact: true, paths: ['M9 11a3 3 0 100-6 3 3 0 000 6', 'M3 20c0-5 12-5 12 0', 'M17 11a3 3 0 100-6', 'M18 14c3 .5 4 3 4 6'] },
  ];
}
