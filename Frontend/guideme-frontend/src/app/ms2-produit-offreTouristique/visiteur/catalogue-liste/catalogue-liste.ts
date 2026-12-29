import { Component, computed, effect, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { DIFFICULTES, LANGUES } from '../../admin/catalogue.model';
import { Recommandations } from '../../../ms5-ai-recommendations/recommandations';
import { message } from '../../admin/catalogue.store';
import { Carte, THEMES, TypeCarte, typeLabel, espace } from '../catalogue-public';
import { CatalogueRecherche, FiltresCatalogue } from '../catalogue-recherche';
import { BanniereProduits } from '../banniere-produits/banniere-produits';
import { MeteoBadge } from '../meteo/meteo-badge';
import { VitrineProduits } from '../vitrine-produits/vitrine-produits';

/**
 * /catalogue : liste publique avec recherche et filtres. Les paramètres d'URL pré-remplissent les filtres.
 * La recherche, les filtres, le tri et la pagination sont faits par MS2 (GET …/recherche), pas dans le navigateur.
 */
@Component({
  selector: 'app-catalogue-liste',
  imports: [FormsModule, RouterLink, VitrineProduits, BanniereProduits, MeteoBadge],
  host: { '[class.vitrine]': "type() === 'PRODUIT'" },
  templateUrl: './catalogue-liste.html',
  styleUrl: './catalogue-liste.scss',
})
export class CatalogueListe {
  private readonly recherche = inject(CatalogueRecherche);
  private readonly recommandations = inject(Recommandations);
  private requete = 0;
  readonly base = espace(inject(Router).currentNavigation()?.finalUrl?.toString() ?? inject(Router).url);

  readonly qUrl = input<string | undefined>(undefined, { alias: 'q' });
  readonly typeUrl = input<string | undefined>(undefined, { alias: 'type' });
  readonly themeUrl = input<string | undefined>(undefined, { alias: 'theme' });
  readonly voyageursUrl = input<string | undefined>(undefined, { alias: 'voyageurs' });
  readonly dateUrl = input<string | undefined>(undefined, { alias: 'date' });

  readonly q = linkedSignal(() => this.qUrl() ?? '');
  readonly type = linkedSignal(() => (this.typeUrl() ?? 'TOUS') as TypeCarte | 'TOUS' | 'PRODUIT');
  readonly theme = linkedSignal(() => this.themeUrl() ?? '');
  readonly voyageurs = linkedSignal<number | null>(() => Number(this.voyageursUrl()) || null);
  readonly date = linkedSignal(() => this.dateUrl() ?? '');
  readonly prixMax = linkedSignal<number | null>(() => null);
  readonly difficulte = linkedSignal(() => '');
  readonly langue = linkedSignal(() => '');
  readonly tri = linkedSignal(() => 'recent');

  readonly types: { cle: TypeCarte | 'TOUS' | 'PRODUIT'; label: string }[] = [
    { cle: 'TOUS', label: 'Tout' }, { cle: 'PRODUIT', label: 'Produits' }, { cle: 'ACTIVITE', label: 'Activités' }, { cle: 'CIRCUIT', label: 'Circuits' }, { cle: 'OFFRE', label: 'Offres' },
  ];
  /** Sur téléphone, les filtres de la page « Produits » sont repliés. */
  readonly filtresOuverts = signal(false);
  readonly themes = THEMES;
  readonly difficultes = DIFFICULTES;
  readonly languesDispo = LANGUES;
  readonly typeLabel = typeLabel;

  readonly cartes = signal<Carte[]>([]);
  readonly total = signal(0);
  readonly page = signal(0);
  readonly pages = signal(0);
  readonly chargement = signal(false);
  readonly erreur = signal<string | null>(null);

  private readonly filtres = computed<FiltresCatalogue>(() => ({
    q: this.q(), type: this.type(), theme: this.theme(), prixMax: this.prixMax(), voyageurs: this.voyageurs(),
    date: this.date(), difficulte: this.difficulte(), langue: this.langue(), tri: this.tri(),
  }));

  constructor() {
    // Chaque changement de critère relance la recherche (page 0) après une courte pause de saisie.
    effect((nettoyer) => {
      const f = this.filtres();
      const minuterie = setTimeout(() => void this.charger(f, 0), 250);
      nettoyer(() => clearTimeout(minuterie));
    });
    // Une fois la saisie terminée, la recherche du touriste compte pour ses recommandations (MS5).
    // Les critères venus de l'URL sont déjà comptés par la page d'accueil.
    effect((nettoyer) => {
      const q = this.q(), theme = this.theme();
      if (q === (this.qUrl() ?? '') && theme === (this.themeUrl() ?? '')) return;
      const texte = `${q} ${THEMES.find((t) => t.cle === theme)?.label ?? ''}`;
      const minuterie = setTimeout(() => this.recommandations.noter('RECHERCHE', { texte }), 1500);
      nettoyer(() => clearTimeout(minuterie));
    });
  }

  /** Numéros affichés dans la pagination : 1, la page courante et ses voisines, la dernière, avec des « … ». */
  readonly numeros = computed<(number | null)[]>(() => {
    const total = this.pages(), courante = this.page();
    const garde = new Set([0, total - 1, courante - 1, courante, courante + 1].filter((n) => n >= 0 && n < total));
    const liste: (number | null)[] = [];
    let precedent = -1;
    for (const n of [...garde].sort((a, b) => a - b)) {
      if (n - precedent > 1) liste.push(null);
      liste.push(n);
      precedent = n;
    }
    return liste;
  });

  aller(page: number) {
    if (page < 0 || page >= this.pages() || page === this.page()) return;
    void this.charger(untracked(this.filtres), page);
    if (typeof document !== 'undefined') document.querySelector('.resultats')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private async charger(f: FiltresCatalogue, page: number) {
    const numero = ++this.requete;
    this.chargement.set(true);
    try {
      const r = await this.recherche.rechercher(f, page);
      if (numero !== this.requete) return; // une recherche plus récente a pris le relais
      this.cartes.set(r.cartes);
      this.total.set(r.total);
      this.pages.set(r.pages);
      this.page.set(page);
      this.erreur.set(null);
    } catch (e) {
      if (numero !== this.requete) return;
      this.cartes.set([]);
      this.total.set(0);
      this.pages.set(0);
      this.erreur.set(message(e));
    } finally {
      if (numero === this.requete) this.chargement.set(false);
    }
  }

  voirResultats() {
    document.querySelector('.resultats')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  /** Vide les filtres sans quitter la page en cours (Offres, Produits…). */
  effacer() {
    this.q.set('');
    this.theme.set('');
    this.voyageurs.set(null);
    this.date.set('');
    this.prixMax.set(null);
    this.difficulte.set('');
    this.langue.set('');
  }
}
