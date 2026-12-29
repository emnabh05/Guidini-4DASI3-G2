import { Dialogues } from '../../../core/dialogue/dialogue.service';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CatalogueStore } from '../catalogue.store';
import { CATALOGUE_CTX } from '../catalogue.context';
import { PaginationTableau } from '../pagination/pagination';
import { paginer } from '../pagination/paginer';
import { CategorieProduit, Produit, STATUTS, StatutPublication, dureeLabel, statutLabel } from '../catalogue.model';

type CleTri = 'duree' | 'prix' | 'date';
const VALEUR_TRI: Record<CleTri, (p: Produit) => number | null | undefined> = {
  duree: (p) => (p.categorie === 'CIRCUIT' ? (p.dureeJours ?? 0) * 1440 : p.dureeMinutes) || null,
  prix: (p) => p.prixAdulte,
  date: (p) => (p.datePrevue ? Date.parse(p.datePrevue) : null),
};
const FORMAT_DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

/**
 * Liste des produits.
 * - Admin : activités OU circuits (data.categorie de la route), tous prestataires confondus.
 * - Prestataire : « Mes produits », activités et circuits du prestataire connecté.
 */
@Component({
  selector: 'app-produits-liste',
  imports: [RouterLink, PaginationTableau],
  templateUrl: './produits-liste.html',
  styleUrl: './produits-liste.scss',
  host: { '(window:scroll)': 'fermerMenu()', '(window:resize)': 'fermerMenu()' },
})
export class ProduitsListe {
  private readonly dialogues = inject(Dialogues);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly store = inject(CatalogueStore);
  readonly ctx = inject(CATALOGUE_CTX);
  readonly prestataire = this.ctx.mode === 'prestataire';

  /** Catégorie imposée par la route (admin) ; absente côté prestataire. */
  readonly categorieRoute = toSignal(this.route.data.pipe(map((d) => d['categorie'] as CategorieProduit | undefined)), {
    initialValue: this.route.snapshot.data['categorie'] as CategorieProduit | undefined,
  });
  /** Filtre de catégorie choisi dans la page (prestataire). */
  readonly categorieFiltre = signal<CategorieProduit | 'TOUS'>('TOUS');
  readonly categorie = computed(() => this.categorieRoute() ?? (this.categorieFiltre() === 'TOUS' ? undefined : this.categorieFiltre()));
  readonly estCircuit = computed(() => this.categorie() === 'CIRCUIT');

  readonly statuts = STATUTS;
  readonly statutLabel = statutLabel;
  readonly dureeLabel = dureeLabel;

  recherche = signal('');
  /** Colonne triée ; sans tri, les derniers modifiés viennent en premier. */
  readonly tri = signal<{ cle: CleTri; sens: 1 | -1 } | null>(null);
  /** `?statut=EN_ATTENTE` (liens du tableau de bord) ouvre la liste déjà filtrée. */
  statut = signal<StatutPublication | 'TOUS'>(
    STATUTS.find((s) => s.value === inject(ActivatedRoute).snapshot.queryParamMap.get('statut'))?.value ?? 'TOUS');

  /** Produits visibles : ceux du prestataire connecté, ou tous pour l'admin. */
  private readonly perimetre = computed(() =>
    this.store.produits().filter((p) => !this.prestataire || p.prestataire === this.ctx.proprietaire),
  );
  private readonly duType = computed(() => this.perimetre().filter((p) => !this.categorie() || p.categorie === this.categorie()));

  readonly nbParCategorie = computed(() => ({
    TOUS: this.perimetre().length,
    ACTIVITE: this.perimetre().filter((p) => p.categorie === 'ACTIVITE').length,
    CIRCUIT: this.perimetre().filter((p) => p.categorie === 'CIRCUIT').length,
  }));

  readonly compteurs = computed(() => {
    const c: Record<string, number> = { TOUS: this.duType().length };
    for (const p of this.duType()) c[p.statut] = (c[p.statut] ?? 0) + 1;
    return c;
  });

  readonly liste = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    const s = this.statut();
    const tri = this.tri();
    return this.duType()
      .filter((p) => s === 'TOUS' || p.statut === s)
      .filter((p) => !q || [p.titre, p.destination, p.prestataire, p.sousCategorie].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => {
        if (tri) {
          const x = VALEUR_TRI[tri.cle](a), y = VALEUR_TRI[tri.cle](b);
          // Une valeur absente reste en bas dans les deux sens.
          if ((x == null) !== (y == null)) return x == null ? 1 : -1;
          if (x != null && y != null && x !== y) return (x - y) * tri.sens;
        }
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  });

  /** 5 produits par page ; retour à la page 1 quand la catégorie, la recherche, le statut ou le tri change. */
  readonly pagination = paginer(this.liste, () => [this.categorie(), this.recherche(), this.statut(), this.tri()]);

  readonly titre = computed(() => (this.prestataire ? 'Mes produits' : this.estCircuit() ? 'Circuits' : 'Activités'));

  /** Croissant, puis décroissant, puis retour à l'ordre habituel. */
  trier(cle: CleTri) {
    this.tri.update((t) => (t?.cle !== cle ? { cle, sens: 1 } : t.sens === 1 ? { cle, sens: -1 } : null));
  }

  ordre(cle: CleTri) {
    const t = this.tri();
    return t?.cle !== cle ? 'none' : t.sens === 1 ? 'ascending' : 'descending';
  }

  dateLabel(p: Produit) {
    return p.datePrevue ? FORMAT_DATE.format(new Date(`${p.datePrevue}T00:00`)) : '';
  }

  /** « douz » s'affiche « Douz » ; la valeur enregistrée ne change pas. */
  majuscule(t: string | undefined) {
    return t ? t.charAt(0).toLocaleUpperCase('fr') + t.slice(1) : '—';
  }

  /** Place le menu « ⋯ » sous son bouton, ou au-dessus s'il manque de place en bas. */
  placerMenu(bouton: HTMLElement, menu: HTMLElement) {
    const r = bouton.getBoundingClientRect();
    const enHaut = window.innerHeight - r.bottom < 110;
    menu.style.right = `${document.documentElement.clientWidth - r.right}px`;
    menu.style.top = enHaut ? 'auto' : `${r.bottom + 6}px`;
    menu.style.bottom = enHaut ? `${window.innerHeight - r.top + 6}px` : 'auto';
  }

  /** Le menu est fixe à l'écran : on le ferme quand la page défile. */
  fermerMenu() {
    document.querySelector<HTMLElement>('.menu-actions:popover-open')?.hidePopover();
  }

  /** L'administrateur peut aussi modifier un produit publié. */
  editable(s: StatutPublication) {
    return this.modifiable(s) || (!this.prestataire && s === 'PUBLIEE');
  }

  lien(p: Produit, ...suite: string[]) {
    return [this.ctx.base, 'produits', p.idProduit, ...suite];
  }

  modifiable(s: StatutPublication) {
    return s === 'BROUILLON' || s === 'REFUSEE';
  }

  soumettre(p: Produit) {
    this.store.essayer(() => this.store.soumettreProduit(p.idProduit), 'Envoyé à l’administrateur pour validation.');
  }

  republier(p: Produit) {
    this.store.essayer(() => this.store.publierProduit(p.idProduit), 'Produit publié.');
  }

  async dupliquer(p: Produit) {
    let nouvelId = 0;
    if (await this.store.essayer(async () => (nouvelId = await this.store.dupliquerProduit(p.idProduit)), 'Copie créée en brouillon.')) {
      this.router.navigate([this.ctx.base, 'produits', nouvelId, 'modifier']);
    }
  }

  async archiver(p: Produit) {
    const oui = await this.dialogues.confirmer({
      titre: 'Archiver ce produit ?', message: `« ${p.titre} » ne sera plus visible par les touristes.`, bouton: 'Archiver', danger: true,
    });
    if (oui) this.store.essayer(() => this.store.archiverProduit(p.idProduit), 'Produit archivé.');
  }

  /** Suppression définitive : seulement brouillon, refusé ou archivé (MS2 refuse aussi un produit inclus dans une offre). */
  supprimable(statut: string) { return statut === 'BROUILLON' || statut === 'REFUSEE' || statut === 'ARCHIVEE'; }

  async supprimer(p: Produit) {
    const oui = await this.dialogues.confirmer({
      titre: 'Supprimer ce produit ?', message: `« ${p.titre} » sera supprimé définitivement. Cette action est irréversible.`, bouton: 'Supprimer', danger: true,
    });
    if (oui) this.store.essayer(() => this.store.supprimerProduit(p.idProduit), 'Produit supprimé.');
  }
}
