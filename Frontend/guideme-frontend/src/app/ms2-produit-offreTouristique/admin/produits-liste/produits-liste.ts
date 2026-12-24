import { Dialogues } from '../../../core/dialogue/dialogue.service';
import { Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CatalogueStore } from '../catalogue.store';
import { CATALOGUE_CTX } from '../catalogue.context';
import { CategorieProduit, Produit, STATUTS, StatutPublication, dureeLabel, statutLabel } from '../catalogue.model';

/**
 * Liste des produits.
 * - Admin : activités OU circuits (data.categorie de la route), tous prestataires confondus.
 * - Prestataire : « Mes produits », activités et circuits du prestataire connecté.
 */
@Component({
  selector: 'app-produits-liste',
  imports: [RouterLink],
  templateUrl: './produits-liste.html',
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
  statut = signal<StatutPublication | 'TOUS'>('TOUS');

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
    return this.duType()
      .filter((p) => s === 'TOUS' || p.statut === s)
      .filter((p) => !q || [p.titre, p.destination, p.prestataire, p.sousCategorie].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  });

  readonly titre = computed(() => (this.prestataire ? 'Mes produits' : this.estCircuit() ? 'Circuits' : 'Activités'));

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
