import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { EtapeCircuit, dureeLabel } from '../../admin/catalogue.model';
import { CatalogueStore, trierEtapes } from '../../admin/catalogue.store';
import { offreVisible, produitVisible, espace } from '../catalogue-public';
import { ReservationDialog } from '../../../ms3-reservations-payments/reservation-dialog';

/** /catalogue/produits/:id : fiche publique (produits publiés seulement). */
@Component({
  selector: 'app-produit-fiche',
  imports: [RouterLink, ReservationDialog],
  templateUrl: './produit-fiche.html',
  styleUrl: './fiche.scss',
})
export class ProduitFiche {
  private readonly store = inject(CatalogueStore);
  readonly base = espace(inject(Router).currentNavigation()?.finalUrl?.toString() ?? inject(Router).url);
  readonly id = input.required<string>();

  readonly p = computed(() => {
    const p = this.store.produit(Number(this.id()));
    return produitVisible(p) ? p : undefined;
  });

  readonly duree = computed(() => (this.p() ? dureeLabel(this.p()!) : ''));

  /** Étapes regroupées par jour. */
  readonly jours = computed(() => {
    const jours = new Map<number, EtapeCircuit[]>();
    for (const e of trierEtapes(this.p()?.etapes ?? [])) jours.set(e.numeroJour, [...(jours.get(e.numeroJour) ?? []), e]);
    return [...jours].map(([jour, etapes]) => ({ jour, etapes }));
  });

  readonly offres = computed(() => this.store.offres().filter((o) => offreVisible(o) && o.produitIds.includes(Number(this.id()))));
}
