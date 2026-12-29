import { Dialogues } from '../../../core/dialogue/dialogue.service';
import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { CatalogueStore } from '../catalogue.store';
import { ADMIN_PROPRIETAIRE, CATALOGUE_CTX } from '../catalogue.context';
import { PaginationTableau } from '../pagination/pagination';
import { paginer } from '../pagination/paginer';
import { OffreProduit, Produit, STATUTS, StatutPublication, statutLabel } from '../catalogue.model';

/** Liste des offres touristiques (admin : toutes ; prestataire : les siennes). */
@Component({
  selector: 'app-offres-liste',
  imports: [RouterLink, DatePipe, PaginationTableau],
  templateUrl: './offres-liste.html',
})
export class OffresListe {
  private readonly dialogues = inject(Dialogues);
  private readonly router = inject(Router);
  readonly store = inject(CatalogueStore);
  readonly ctx = inject(CATALOGUE_CTX);
  readonly prestataire = this.ctx.mode === 'prestataire';
  readonly statuts = STATUTS;
  readonly statutLabel = statutLabel;

  recherche = signal('');
  /** `?statut=EN_ATTENTE` (liens du tableau de bord) ouvre la liste déjà filtrée. */
  statut = signal<StatutPublication | 'TOUS'>(
    STATUTS.find((s) => s.value === inject(ActivatedRoute).snapshot.queryParamMap.get('statut'))?.value ?? 'TOUS');

  private readonly perimetre = computed(() =>
    this.store.offres().filter((o) => !this.prestataire || o.prestataire === this.ctx.proprietaire),
  );

  readonly compteurs = computed(() => {
    const c: Record<string, number> = { TOUS: this.perimetre().length };
    for (const o of this.perimetre()) c[o.statut] = (c[o.statut] ?? 0) + 1;
    return c;
  });

  readonly liste = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    const s = this.statut();
    return this.perimetre()
      .filter((o) => s === 'TOUS' || o.statut === s)
      .filter((o) => !q || [o.titre, o.prestataire, ...this.produits(o).map((p) => p.titre)].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  });

  /** 5 offres par page ; retour à la page 1 quand la recherche ou le statut change. */
  readonly pagination = paginer(this.liste, () => [this.recherche(), this.statut()]);

  produits(o: OffreProduit) {
    return o.produitIds.map((id) => this.store.produit(id)).filter((p): p is Produit => !!p);
  }

  lien(o: OffreProduit) {
    return [this.ctx.base, 'offres', o.idOffre, 'modifier'];
  }

  /** Lien vers un produit : côté prestataire, seulement s'il lui appartient. */
  lienProduit(p: Produit) {
    return !this.prestataire || p.prestataire === this.ctx.proprietaire ? [this.ctx.base, 'produits', p.idProduit] : null;
  }

  modifiable(s: StatutPublication) {
    return s === 'BROUILLON' || s === 'REFUSEE';
  }

  /** L'administrateur peut aussi modifier une offre publiée. */
  editable(s: StatutPublication) {
    return this.modifiable(s) || (!this.prestataire && s === 'PUBLIEE');
  }

  /** L'administrateur publie ses propres offres et remet en ligne une offre archivée. */
  peutPublier(o: OffreProduit) {
    return !this.prestataire && (o.statut === 'ARCHIVEE' || (o.prestataire === ADMIN_PROPRIETAIRE && this.modifiable(o.statut)));
  }

  soumettre(o: OffreProduit) {
    this.store.essayer(() => this.store.soumettreOffre(o.idOffre), 'Offre envoyée à l’administrateur pour validation.');
  }

  accepter(o: OffreProduit) {
    this.store.essayer(() => this.store.accepterOffre(o.idOffre), 'Offre acceptée et publiée.');
  }

  async refuser(o: OffreProduit) {
    const motif = await this.dialogues.saisir({
      titre: 'Refuser cette offre ?', message: `« ${o.titre} » sera renvoyée au prestataire.`, champ: 'Motif du refus', bouton: 'Refuser', danger: true,
    });
    if (motif !== null) this.store.essayer(() => this.store.refuserOffre(o.idOffre, motif), 'Offre refusée.');
  }

  publier(o: OffreProduit) {
    this.store.essayer(() => this.store.publierOffre(o.idOffre), 'Offre publiée.');
  }

  async archiver(o: OffreProduit) {
    const oui = await this.dialogues.confirmer({
      titre: 'Archiver cette offre ?', message: `« ${o.titre} » ne sera plus visible par les touristes.`, bouton: 'Archiver', danger: true,
    });
    if (oui) this.store.essayer(() => this.store.archiverOffre(o.idOffre), 'Offre archivée.');
  }

  /** Suppression définitive : seulement brouillon, refusée ou archivée. */
  supprimable(statut: string) { return statut === 'BROUILLON' || statut === 'REFUSEE' || statut === 'ARCHIVEE'; }

  async supprimer(o: OffreProduit) {
    const oui = await this.dialogues.confirmer({
      titre: 'Supprimer cette offre ?', message: `« ${o.titre} » sera supprimée définitivement. Les produits inclus sont conservés.`, bouton: 'Supprimer', danger: true,
    });
    if (oui) this.store.essayer(() => this.store.supprimerOffre(o.idOffre), 'Offre supprimée.');
  }

  async dupliquer(o: OffreProduit) {
    let id = 0;
    if (await this.store.essayer(async () => (id = await this.store.dupliquerOffre(o.idOffre)), 'Copie créée en brouillon.')) {
      this.router.navigate([this.ctx.base, 'offres', id, 'modifier']);
    }
  }
}
