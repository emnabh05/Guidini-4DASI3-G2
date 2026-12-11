import { DatePipe } from '@angular/common';
import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { dureeLabel } from '../../admin/catalogue.model';
import { CatalogueStore } from '../../admin/catalogue.store';
import { offreVisible, produitVisible, espace } from '../catalogue-public';
import { ReservationDialog } from '../../../ms3-reservations-payments/reservation-dialog';

/** /catalogue/offres/:id : fiche publique d'une offre publiée et non expirée. */
@Component({
  selector: 'app-offre-fiche',
  imports: [RouterLink, DatePipe, ReservationDialog],
  templateUrl: './offre-fiche.html',
  styleUrl: '../produit-fiche/fiche.scss',
})
export class OffreFiche {
  private readonly store = inject(CatalogueStore);
  readonly base = espace(inject(Router).currentNavigation()?.finalUrl?.toString() ?? inject(Router).url);
  readonly id = input.required<string>();
  readonly dureeLabel = dureeLabel;

  readonly o = computed(() => {
    const o = this.store.offre(Number(this.id()));
    return offreVisible(o) ? o : undefined;
  });

  readonly produits = computed(() => this.store.produits().filter((p) => produitVisible(p) && this.o()?.produitIds.includes(p.idProduit)));
  readonly image = computed(() => this.produits().find((p) => p.imagePrincipale)?.imagePrincipale);
  readonly lieu = computed(() => [...new Set(this.produits().map((p) => p.destination).filter(Boolean))].join(' · '));

  /** Prix des produits achetés séparément, affiché seulement si l'offre est plus avantageuse. */
  readonly prixSepare = computed(() => {
    const total = this.produits().reduce((s, p) => s + (p.prixAdulte ?? 0), 0);
    return total > (this.o()?.prixGlobal ?? Infinity) ? total : null;
  });
}
