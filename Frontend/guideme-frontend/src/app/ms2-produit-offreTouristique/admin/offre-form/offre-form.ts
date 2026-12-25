import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { CatalogueStore } from '../catalogue.store';
import { ADMIN_PROPRIETAIRE, CATALOGUE_CTX } from '../catalogue.context';
import { OffreProduit, Produit, dureeLabel, statutLabel } from '../catalogue.model';

/** Création (/offres/nouvelle) et modification ou consultation (/offres/:id/modifier) d'une offre touristique. */
@Component({
  selector: 'app-offre-form',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './offre-form.html',
  styleUrl: './offre-form.scss',
})
export class OffreForm {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly store = inject(CatalogueStore);
  readonly ctx = inject(CATALOGUE_CTX);
  readonly prestataire = this.ctx.mode === 'prestataire';
  readonly statutLabel = statutLabel;
  readonly dureeLabel = dureeLabel;

  o: OffreProduit;
  readonly edition: boolean;
  erreur = signal<string | null>(null);
  recherche = signal('');
  motif = signal('');

  constructor() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const trouvee = id ? this.store.offre(id) : undefined;
    // Un prestataire ne modifie que ses propres offres.
    const existante = trouvee && (!this.prestataire || trouvee.prestataire === this.ctx.proprietaire) ? trouvee : undefined;
    this.o = existante ? structuredClone(existante) : this.store.nouvelleOffre(this.ctx.proprietaire);
    this.edition = !!existante;
  }

  readonly retour = this.ctx.base + '/offres';

  get verrouille() {
    const s = this.statutActuel;
    return this.edition && s !== 'BROUILLON' && s !== 'REFUSEE' && !this.enLigne;
  }

  /** Offre publiée ouverte par l'administrateur : modifiable, et elle reste publiée. */
  get enLigne() {
    return this.edition && !this.prestataire && this.statutActuel === 'PUBLIEE';
  }

  /** Les touristes ne voient une offre que pendant sa période de validité. */
  get visibilite() {
    const { dateDebut, dateFin } = this.o;
    const d = new Date();
    const jour = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const fr = (v: string) => v.split('-').reverse().join('/');
    if (dateDebut && dateDebut > jour) return `Les touristes la verront à partir du ${fr(dateDebut)}.`;
    if (dateFin && dateFin < jour) return `Période terminée le ${fr(dateFin)} : les touristes ne la voient plus.`;
    return 'Visible par les touristes en ce moment.';
  }

  get statutActuel() {
    return this.store.offre(this.o.idOffre)?.statut ?? this.o.statut;
  }

  /**
   * Produits proposés (jamais les archivés, règle MS2) :
   * admin → tous ; prestataire → les siens + les produits publiés des autres.
   */
  readonly candidats = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    return this.store
      .produits()
      .filter((p) => p.statut !== 'ARCHIVEE')
      .filter((p) => !this.prestataire || p.prestataire === this.ctx.proprietaire || p.statut === 'PUBLIEE')
      .filter((p) => !q || [p.titre, p.destination].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => Number(b.statut === 'PUBLIEE') - Number(a.statut === 'PUBLIEE') || a.titre.localeCompare(b.titre));
  });

  get choisis(): Produit[] {
    return this.o.produitIds.map((id) => this.store.produit(id)).filter((p): p is Produit => !!p);
  }

  get prixSepare() {
    return this.choisis.reduce((s, p) => s + (p.prixAdulte ?? 0), 0);
  }

  get economie() {
    const sep = this.prixSepare, g = this.o.prixGlobal;
    if (!sep || g == null || g >= sep) return null;
    return { montant: Math.round((sep - g) * 100) / 100, pct: Math.round(((sep - g) / sep) * 100) };
  }

  get nonPublies() {
    return this.choisis.filter((p) => p.statut !== 'PUBLIEE');
  }

  basculer(p: Produit) {
    if (this.verrouille) return;
    const ids = this.o.produitIds;
    this.o.produitIds = ids.includes(p.idProduit) ? ids.filter((x) => x !== p.idProduit) : [...ids, p.idProduit];
  }

  /** L'administration publie directement ses propres offres (règle MS2). */
  get publicationDirecte() {
    return !this.prestataire && (!this.edition || this.o.prestataire === ADMIN_PROPRIETAIRE);
  }

  /** « Ajouter » côté admin : enregistre puis publie, sans demande de validation. */
  async ajouter() {
    const ok = await this.store.essayer(
      async () => this.store.publierOffre(await this.store.enregistrerOffre(this.o, false)),
      this.edition ? 'Offre publiée.' : 'Offre ajoutée et publiée.',
    );
    if (ok) {
      this.erreur.set(null);
      this.router.navigateByUrl(this.retour);
    } else {
      this.erreur.set(this.store.toast()?.texte ?? 'Ajout impossible.');
    }
  }

  async enregistrer(soumettre: boolean) {
    let id = 0;
    const ok = await this.store.essayer(
      async () => (id = await this.store.enregistrerOffre(this.o, soumettre)),
      soumettre ? 'Offre envoyée à la validation.' : this.enLigne ? 'Offre mise à jour.' : 'Brouillon enregistré.',
    );
    if (ok) {
      this.erreur.set(null);
      this.router.navigateByUrl(this.retour);
    } else {
      this.erreur.set(this.store.toast()?.texte ?? 'Enregistrement impossible.');
    }
  }

  async accepter() {
    if (await this.store.essayer(() => this.store.accepterOffre(this.o.idOffre), 'Offre acceptée et publiée.')) this.router.navigateByUrl(this.retour);
  }

  async refuser() {
    if (await this.store.essayer(() => this.store.refuserOffre(this.o.idOffre, this.motif()), 'Offre refusée.')) this.router.navigateByUrl(this.retour);
  }
}
