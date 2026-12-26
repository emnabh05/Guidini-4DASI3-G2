import { Component, ViewEncapsulation, computed, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavbarPrestataire } from '../../../ms4-missions-offers/espace-prestataire/navbar-prestataire';
import { CatalogueStore } from '../catalogue.store';
import { CATALOGUE_CTX } from '../catalogue.context';

/** Mise en page de l'espace prestataire (barre commune + contenu) : produits et offres MS2, conflits MS7. */
@Component({
  selector: 'app-prestataire-shell',
  imports: [RouterOutlet, NavbarPrestataire],
  templateUrl: './prestataire-shell.html',
  // Styles communs du catalogue (définis avec l'espace admin) + mise en page propre au prestataire.
  styleUrls: ['../admin-shell/admin-shell.scss', './prestataire-shell.scss'],
  encapsulation: ViewEncapsulation.None,
})
export class PrestataireShell {
  readonly store = inject(CatalogueStore);
  readonly ctx = inject(CATALOGUE_CTX);

  /** Produits refusés ou en attente : ce que le prestataire doit surveiller. */
  readonly aTraiter = computed(
    () => this.store.produits().filter((p) => p.prestataire === this.ctx.proprietaire && p.statut === 'REFUSEE').length +
      this.store.offres().filter((o) => o.prestataire === this.ctx.proprietaire && o.statut === 'REFUSEE').length,
  );
}
