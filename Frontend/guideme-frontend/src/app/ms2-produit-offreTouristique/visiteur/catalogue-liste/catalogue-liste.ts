import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DIFFICULTES, LANGUES } from '../../admin/catalogue.model';
import { CatalogueStore } from '../../admin/catalogue.store';
import { THEMES, TypeCarte, aTheme, cartesPubliques, correspond, typeLabel, espace } from '../catalogue-public';

/** /catalogue : liste publique avec recherche et filtres. Les paramètres d'URL pré-remplissent les filtres. */
@Component({
  selector: 'app-catalogue-liste',
  imports: [FormsModule, RouterLink],
  templateUrl: './catalogue-liste.html',
  styleUrl: './catalogue-liste.scss',
})
export class CatalogueListe {
  private readonly store = inject(CatalogueStore);
  readonly base = espace(inject(Router).currentNavigation()?.finalUrl?.toString() ?? inject(Router).url);

  readonly qUrl = input<string | undefined>(undefined, { alias: 'q' });
  readonly typeUrl = input<string | undefined>(undefined, { alias: 'type' });
  readonly themeUrl = input<string | undefined>(undefined, { alias: 'theme' });
  readonly voyageursUrl = input<string | undefined>(undefined, { alias: 'voyageurs' });
  readonly dateUrl = input<string | undefined>(undefined, { alias: 'date' });

  readonly q = linkedSignal(() => this.qUrl() ?? '');
  readonly type = linkedSignal(() => (this.typeUrl() ?? 'TOUS') as TypeCarte | 'TOUS');
  readonly theme = linkedSignal(() => this.themeUrl() ?? '');
  readonly voyageurs = linkedSignal<number | null>(() => Number(this.voyageursUrl()) || null);
  readonly date = linkedSignal(() => this.dateUrl() ?? '');
  readonly prixMax = linkedSignal<number | null>(() => null);
  readonly difficulte = linkedSignal(() => '');
  readonly langue = linkedSignal(() => '');
  readonly tri = linkedSignal(() => 'recent');

  readonly types: { cle: TypeCarte | 'TOUS'; label: string }[] = [
    { cle: 'TOUS', label: 'Tout' }, { cle: 'ACTIVITE', label: 'Activités' }, { cle: 'CIRCUIT', label: 'Circuits' }, { cle: 'OFFRE', label: 'Offres' },
  ];
  readonly themes = THEMES;
  readonly difficultes = DIFFICULTES;
  readonly languesDispo = LANGUES;
  readonly typeLabel = typeLabel;

  readonly erreur = this.store.erreur;

  private readonly toutes = computed(() => cartesPubliques(this.store.produits(), this.store.offres()));

  readonly resultats = computed(() => {
    const type = this.type(), max = this.prixMax(), n = this.voyageurs(), date = this.date();
    const diff = this.difficulte(), langue = this.langue();
    const liste = this.toutes().filter((c) =>
      (type === 'TOUS' || c.type === type) &&
      correspond(c, this.q()) &&
      aTheme(c, this.theme()) &&
      (max == null || (c.prix != null && c.prix <= max)) &&
      (!n || c.capacite == null || c.capacite >= n) &&
      // Seules les offres ont une période de validité.
      (!date || c.type !== 'OFFRE' || ((!c.dateDebut || c.dateDebut <= date) && (!c.dateFin || c.dateFin >= date))) &&
      (!diff || c.difficultes.includes(diff)) &&
      (!langue || c.langues.includes(langue)),
    );
    const prix = (v: number | null, defaut: number) => v ?? defaut;
    if (this.tri() === 'prix-asc') return liste.sort((a, b) => prix(a.prix, Infinity) - prix(b.prix, Infinity));
    if (this.tri() === 'prix-desc') return liste.sort((a, b) => prix(b.prix, -1) - prix(a.prix, -1));
    return liste.sort((a, b) => b.creeLe.localeCompare(a.creeLe));
  });

  effacer() {
    this.q.set('');
    this.type.set('TOUS');
    this.theme.set('');
    this.voyageurs.set(null);
    this.date.set('');
    this.prixMax.set(null);
    this.difficulte.set('');
    this.langue.set('');
  }
}
