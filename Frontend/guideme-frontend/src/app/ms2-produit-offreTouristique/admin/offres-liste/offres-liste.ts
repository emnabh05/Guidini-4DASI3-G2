import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { CatalogueStore } from '../catalogue.store';
import { ADMIN_PROPRIETAIRE, CATALOGUE_CTX } from '../catalogue.context';
import { OffreProduit, Produit, STATUTS, StatutPublication, statutLabel } from '../catalogue.model';

/** Liste des offres touristiques (admin : toutes ; prestataire : les siennes). */
@Component({
  selector: 'app-offres-liste',
  imports: [RouterLink, DatePipe],
  templateUrl: './offres-liste.html',
})
export class OffresListe {
  private readonly router = inject(Router);
  readonly store = inject(CatalogueStore);
  readonly ctx = inject(CATALOGUE_CTX);
  readonly prestataire = this.ctx.mode === 'prestataire';
  readonly statuts = STATUTS;
  readonly statutLabel = statutLabel;

  recherche = signal('');
  statut = signal<StatutPublication | 'TOUS'>('TOUS');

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

  peutPublier(o: OffreProduit) {
    return !this.prestataire && o.prestataire === ADMIN_PROPRIETAIRE && this.modifiable(o.statut);
  }

  soumettre(o: OffreProduit) {
    this.store.essayer(() => this.store.soumettreOffre(o.idOffre), 'Offre envoyée à l’administrateur pour validation.');
  }

  accepter(o: OffreProduit) {
    this.store.essayer(() => this.store.accepterOffre(o.idOffre), 'Offre acceptée et publiée.');
  }

  refuser(o: OffreProduit) {
    const motif = prompt(`Motif du refus de « ${o.titre} » :`);
    if (motif !== null) this.store.essayer(() => this.store.refuserOffre(o.idOffre, motif), 'Offre refusée.');
  }

  publier(o: OffreProduit) {
    this.store.essayer(() => this.store.publierOffre(o.idOffre), 'Offre publiée.');
  }

  archiver(o: OffreProduit) {
    if (confirm(`Archiver l’offre « ${o.titre} » ?`)) this.store.essayer(() => this.store.archiverOffre(o.idOffre), 'Offre archivée.');
  }

  dupliquer(o: OffreProduit) {
    let id = 0;
    if (this.store.essayer(() => (id = this.store.dupliquerOffre(o.idOffre)), 'Copie créée en brouillon.')) {
      this.router.navigate([this.ctx.base, 'offres', id, 'modifier']);
    }
  }
}
