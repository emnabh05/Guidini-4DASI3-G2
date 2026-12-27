import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CatalogueStore } from '../../admin/catalogue.store';
import { cartesPubliques, typeLabel } from '../catalogue-public';
import { Favoris } from './favoris.service';

/** /touriste/favoris : les produits publiés marqués d'un cœur. */
@Component({
  selector: 'app-mes-favoris',
  imports: [RouterLink],
  templateUrl: './mes-favoris.html',
  styleUrl: './mes-favoris.scss',
})
export class MesFavoris {
  private readonly store = inject(CatalogueStore);
  readonly favoris = inject(Favoris);
  readonly typeLabel = typeLabel;
  readonly cartes = computed(() =>
    cartesPubliques(this.store.produits(), []).filter((c) => this.favoris.ids().has(c.id)));
}
