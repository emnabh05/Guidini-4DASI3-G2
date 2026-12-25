import { Dialogues } from '../../../core/dialogue/dialogue.service';
import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, input, numberAttribute, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { CatalogueStore, ProduitApi, trierEtapes } from '../catalogue.store';
import { ADMIN_PROPRIETAIRE, CATALOGUE_CTX } from '../catalogue.context';
import { EtapeCircuit, dureeLabel, statutLabel } from '../catalogue.model';
import { dureeEtape, minutesLabel, titreEtape, typeEtapeLabel } from '../../programme/programme';
import { DepartInfos } from '../../visiteur/depart-infos/depart-infos';
import { MS2_URL } from '../../api';

/** Fiche détaillée d'une activité ou d'un circuit (admin : modération ; prestataire : suivi de sa demande). */
@Component({
  selector: 'app-produit-detail',
  imports: [RouterLink, DatePipe, DepartInfos],
  templateUrl: './produit-detail.html',
  styleUrl: './produit-detail.scss',
})
export class ProduitDetail {
  private readonly dialogues = inject(Dialogues);
  private readonly router = inject(Router);
  readonly store = inject(CatalogueStore);
  readonly ctx = inject(CATALOGUE_CTX);
  readonly prestataire = this.ctx.mode === 'prestataire';

  /** Paramètre de route :id (withComponentInputBinding). */
  readonly id = input.required({ transform: numberAttribute });

  /** Un prestataire ne voit que ses propres produits. */
  readonly p = computed(() => {
    const p = this.store.produit(this.id());
    return p && (!this.prestataire || p.prestataire === this.ctx.proprietaire) ? p : undefined;
  });
  /** Nom de la personne qui a créé le produit, lu dans MS1 (null tant qu'il n'est pas connu). */
  readonly createur = signal<string | null>(null);
  private readonly createurId = computed(() => (this.p() as ProduitApi | undefined)?.proprietaireId);

  constructor() {
    const http = inject(HttpClient);
    effect((onCleanup) => {
      const id = this.createurId();
      this.createur.set(null);
      if (!id || this.prestataire) return;
      // MS1 est derrière la même Gateway que MS2.
      const appel = http.get<{ nom: string; prenom: string }>(`${MS2_URL}/utilisateurs/${id}`).subscribe({
        next: (u) => this.createur.set(`${u.prenom} ${u.nom}`.trim()),
        error: () => this.createur.set(null), // compte introuvable : on garde le libellé existant
      });
      onCleanup(() => appel.unsubscribe());
    });
  }

  readonly jours = computed(() => {
    const groupes = new Map<number, EtapeCircuit[]>();
    for (const e of trierEtapes(this.p()?.etapes ?? [])) groupes.set(e.numeroJour, [...(groupes.get(e.numeroJour) ?? []), e]);
    return [...groupes.entries()].map(([jour, etapes]) => ({ jour, etapes }));
  });
  readonly offres = computed(() =>
    this.store.offres().filter((o) => o.produitIds.includes(this.id()) && (!this.prestataire || o.prestataire === this.ctx.proprietaire)),
  );
  readonly listeRetour = computed(() => {
    if (this.prestataire) return `${this.ctx.base}/produits`;
    return `${this.ctx.base}/${this.p()?.categorie === 'CIRCUIT' ? 'circuits' : 'activites'}`;
  });
  /** Publication directe : seulement par l'admin, sur ses propres produits (règle MS2). */
  readonly peutPublier = computed(() => !this.prestataire && this.p()?.prestataire === ADMIN_PROPRIETAIRE && this.modifiable());

  readonly titre = titreEtape;
  readonly typeLabel = typeEtapeLabel;
  readonly duree = dureeEtape;
  readonly minutesLabel = minutesLabel;
  readonly dureeLabel = dureeLabel;
  readonly statutLabel = statutLabel;

  /** Onglet choisi ; par défaut « Itinéraire » pour un circuit, « Informations » sinon. */
  private readonly ongletChoisi = signal<'itineraire' | 'infos' | null>(null);
  readonly onglet = computed(() => this.ongletChoisi() ?? (this.p()?.categorie === 'CIRCUIT' ? 'itineraire' : 'infos'));
  choisirOnglet(o: 'itineraire' | 'infos') { this.ongletChoisi.set(o); }
  motif = signal('');

  modifiable() {
    const s = this.p()?.statut;
    return s === 'BROUILLON' || s === 'REFUSEE';
  }

  /** L'administrateur peut aussi modifier un produit publié. */
  editable() {
    return this.modifiable() || (!this.prestataire && this.p()?.statut === 'PUBLIEE');
  }

  republier() {
    this.store.essayer(() => this.store.publierProduit(this.id()), 'Produit publié.');
  }

  liste(v?: string) {
    return (v ?? '').split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
  }

  soumettre() { this.store.essayer(() => this.store.soumettreProduit(this.id()), 'Envoyé à l’administrateur pour validation.'); }
  accepter() { this.store.essayer(() => this.store.accepterProduit(this.id()), 'Produit accepté et publié.'); }
  publier() { this.store.essayer(() => this.store.publierProduit(this.id()), 'Produit publié.'); }

  async archiver() {
    const id = this.id();
    const oui = await this.dialogues.confirmer({
      titre: 'Archiver ce produit ?', message: `« ${this.p()?.titre} » ne sera plus visible par les touristes.`, bouton: 'Archiver', danger: true,
    });
    if (oui) this.store.essayer(() => this.store.archiverProduit(id), 'Produit archivé.');
  }

  async supprimer() {
    const id = this.id();
    const oui = await this.dialogues.confirmer({
      titre: 'Supprimer ce produit ?', message: `« ${this.p()?.titre} » sera supprimé définitivement. Cette action est irréversible.`, bouton: 'Supprimer', danger: true,
    });
    if (oui && await this.store.essayer(() => this.store.supprimerProduit(id), 'Produit supprimé.')) {
      this.router.navigateByUrl(this.listeRetour());
    }
  }

  async refuser() {
    if (await this.store.essayer(() => this.store.refuserProduit(this.id(), this.motif()), 'Produit refusé, le prestataire sera notifié.')) {
      this.motif.set('');
    }
  }

  async dupliquer() {
    let nouvelId = 0;
    if (await this.store.essayer(async () => (nouvelId = await this.store.dupliquerProduit(this.id())), 'Copie créée en brouillon.')) {
      this.router.navigate([this.ctx.base, 'produits', nouvelId, 'modifier']);
    }
  }
}
