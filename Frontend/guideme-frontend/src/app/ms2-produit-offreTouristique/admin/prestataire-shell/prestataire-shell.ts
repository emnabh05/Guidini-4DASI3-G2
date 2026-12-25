import { Component, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { Session } from '../../../ms1-users/session';
import { CatalogueStore } from '../catalogue.store';
import { CATALOGUE_CTX } from '../catalogue.context';

/** Mise en page de l'espace prestataire pour le catalogue MS2 : /prestataire/produits, /prestataire/offres. */
@Component({
  selector: 'app-prestataire-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './prestataire-shell.html',
  // Styles communs du catalogue (définis avec l'espace admin) + mise en page propre au prestataire.
  styleUrls: ['../admin-shell/admin-shell.scss', './prestataire-shell.scss'],
  encapsulation: ViewEncapsulation.None,
})
export class PrestataireShell {
  private readonly session = inject(Session);
  readonly router = inject(Router);
  readonly store = inject(CatalogueStore);
  readonly ctx = inject(CATALOGUE_CTX);

  menuOuvert = signal(false);
  navMobile = signal(false);

  /** Produits refusés ou en attente : ce que le prestataire doit surveiller. */
  readonly aTraiter = computed(
    () => this.store.produits().filter((p) => p.prestataire === this.ctx.proprietaire && p.statut === 'REFUSEE').length +
      this.store.offres().filter((o) => o.prestataire === this.ctx.proprietaire && o.statut === 'REFUSEE').length,
  );

  nav = [
    { label: 'Accueil', link: '/prestataire', exact: true, icon: ['M3 11l9-8 9 8', 'M5 10v11h5v-7h4v7h5V10'] },
    { label: 'Mes Produits', link: '/prestataire/produits', exact: false, icon: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5M12 12v9'] },
    { label: 'Offre touristique', link: '/prestataire/offres', exact: false, icon: ['M3 12V4h8l10 10-8 8z', 'M7.5 8.5h.01'] },
    { label: 'Mes Missions', link: '/prestataire', exact: true, icon: ['M3 8h18v12H3z', 'M8 8V5h8v3', 'M3 13h18'] },
    { label: 'Conflits', link: '/prestataire/conflits', exact: false, icon: ['M12 3L2 21h20z', 'M12 10v5M12 18h.01'] },
    { label: 'Réservations', link: '/prestataire', exact: true, icon: ['M3 5h18v16H3z', 'M3 10h18M8 3v4M16 3v4'] },
  ];

  logout() {
    this.session.logout();
  }
}
