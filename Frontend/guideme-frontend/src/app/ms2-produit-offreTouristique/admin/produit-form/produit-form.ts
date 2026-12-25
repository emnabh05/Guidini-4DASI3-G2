import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CatalogueStore, trierEtapes, validerProduit } from '../catalogue.store';
import { ADMIN_PROPRIETAIRE, CATALOGUE_CTX } from '../catalogue.context';
import { CategorieProduit, DIFFICULTES, EtapeCircuit, LANGUES, Produit, dureeLabel, statutLabel } from '../catalogue.model';
import { CarteLieux, PointCarte, Position } from '../../carte/carte-lieux';
import { reduireImage } from './reduire-image';

/** Création (/produits/nouveau?categorie=) et modification (/produits/:id/modifier) d'une activité ou d'un circuit. */
@Component({
  selector: 'app-produit-form',
  imports: [FormsModule, RouterLink, CarteLieux],
  templateUrl: './produit-form.html',
  styleUrl: './produit-form.scss',
})
export class ProduitForm {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly store = inject(CatalogueStore);
  readonly ctx = inject(CATALOGUE_CTX);
  readonly prestataire = this.ctx.mode === 'prestataire';

  readonly langues = LANGUES;
  readonly difficultes = DIFFICULTES;
  readonly dureeLabel = dureeLabel;
  readonly statutLabel = statutLabel;
  /** Photo en cours d'envoi, et message si elle est refusée. */
  readonly envoi = signal(false);
  readonly erreurImage = signal<string | null>(null);

  /** Seulement la photo de ce produit. */
  get vignettes() {
    return this.p.imagePrincipale ? [this.p.imagePrincipale] : [];
  }

  async importer(champ: HTMLInputElement) {
    const fichier = champ.files?.[0];
    champ.value = ''; // permet de rechoisir le même fichier
    if (!fichier) return;
    this.erreurImage.set(null);
    this.envoi.set(true);
    try {
      this.p.imagePrincipale = await this.store.envoyerImage(await reduireImage(fichier));
    } catch (e) {
      const err = e as { status?: number; message?: string; error?: { detail?: string } };
      this.erreurImage.set(
        err.status === undefined ? (err.message ?? 'Envoi impossible.')
          : (err.error?.detail ?? `Envoi impossible (${err.status}). Vérifiez que MS2 est démarré et à jour.`),
      );
    } finally {
      this.envoi.set(false);
    }
  }

  p: Produit;
  readonly edition: boolean;
  readonly verrouille: boolean;
  /** Produit déjà publié, corrigé par l'administrateur : il reste publié. */
  readonly publie: boolean;
  erreur = signal<string | null>(null);
  tente = signal(false);

  /** Brouillon de la prochaine étape à ajouter. */
  etape: EtapeCircuit = this.etapeVide(1);

  constructor() {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const trouve = id ? this.store.produit(id) : undefined;
    // Un prestataire ne peut modifier que ses propres produits (AccesUtilisateur.proprietaire).
    const existant = trouve && (!this.prestataire || trouve.prestataire === this.ctx.proprietaire) ? trouve : undefined;
    if (existant) {
      this.p = structuredClone(existant);
      this.edition = true;
    } else {
      const cat = this.route.snapshot.queryParamMap.get('categorie') === 'CIRCUIT' ? 'CIRCUIT' : 'ACTIVITE';
      this.p = this.store.nouveauProduit(cat, this.ctx.proprietaire);
      this.edition = false;
    }
    this.publie = this.edition && !this.prestataire && this.p.statut === 'PUBLIEE';
    this.verrouille = this.edition && !this.publie && !['BROUILLON', 'REFUSEE'].includes(this.p.statut);
    this.etape = this.etapeVide(1);
  }

  /** Vrai si la page d'origine a déjà fixé le type (?categorie=) ou s'il s'agit d'une modification. */
  get typeImpose() {
    return this.edition || this.route.snapshot.queryParamMap.has('categorie');
  }

  get estCircuit() {
    return this.p.categorie === 'CIRCUIT';
  }

  get listeRetour() {
    if (this.prestataire) return `${this.ctx.base}/produits`;
    return `${this.ctx.base}/${this.estCircuit ? 'circuits' : 'activites'}`;
  }

  get annuler() {
    return this.edition ? `${this.ctx.base}/produits/${this.p.idProduit}` : this.listeRetour;
  }

  changerCategorie(c: CategorieProduit) {
    if (this.edition || this.p.categorie === c) return;
    this.p.categorie = c;
    if (c === 'CIRCUIT') {
      this.p.dureeJours ??= 3;
      this.p.dureeMinutes = null;
    } else {
      this.p.dureeMinutes ??= 120;
      this.p.dureeJours = null;
      this.p.etapes = [];
    }
  }

  // ----- Langues (stockées "Français, Anglais" comme en base) -----
  get languesChoisies(): string[] {
    return (this.p.langues ?? '').split(',').map((l) => l.trim()).filter(Boolean);
  }
  basculerLangue(l: string) {
    const set = new Set(this.languesChoisies);
    set.has(l) ? set.delete(l) : set.add(l);
    this.p.langues = LANGUES.filter((x) => set.has(x)).join(', ');
  }

  // ----- Durée d'une activité saisie en heures + minutes -----
  get heures() {
    return Math.floor((this.p.dureeMinutes ?? 0) / 60);
  }
  get minutes() {
    return (this.p.dureeMinutes ?? 0) % 60;
  }
  setDuree(h: number | null, m: number | null) {
    const total = (Number(h) || 0) * 60 + (Number(m) || 0);
    this.p.dureeMinutes = total > 0 ? total : null;
  }

  // ----- Étapes du circuit -----
  get jours(): number[] {
    const max = Math.max(this.p.dureeJours ?? 1, ...this.p.etapes.map((e) => e.numeroJour), 1);
    return Array.from({ length: max }, (_, i) => i + 1);
  }
  etapesDuJour(j: number) {
    return trierEtapes(this.p.etapes).filter((e) => e.numeroJour === j);
  }

  private etapeVide(jour: number): EtapeCircuit {
    const ordre = (this.p?.etapes ?? []).filter((e) => e.numeroJour === jour).length + 1;
    return { numeroJour: jour, ordre, lieu: '', heureDebut: '', heureFin: '', distanceKm: null, description: '' };
  }

  changerJourEtape(j: number) {
    this.etape = { ...this.etape, numeroJour: Number(j), ordre: this.etapeVide(Number(j)).ordre };
  }

  ajouterEtape() {
    const e = this.etape;
    if (!e.lieu.trim()) return this.erreur.set('Indiquez le lieu de l’étape.');
    if (e.heureDebut && e.heureFin && e.heureFin <= e.heureDebut) return this.erreur.set('L’heure de fin doit suivre l’heure de début.');
    if (this.p.dureeJours && e.numeroJour > this.p.dureeJours) return this.erreur.set('Ce jour dépasse la durée du circuit.');
    this.erreur.set(null);
    this.p.etapes = [...this.p.etapes, { ...e, lieu: e.lieu.trim() }];
    this.etape = this.etapeVide(e.numeroJour);
  }

  supprimerEtape(e: EtapeCircuit) {
    if (this.cible === e) this.cible = null;
    this.p.etapes = this.p.etapes.filter((x) => x !== e);
    this.renumeroter(e.numeroJour);
    this.etape = this.etapeVide(this.etape.numeroJour);
  }

  deplacerEtape(e: EtapeCircuit, sens: -1 | 1) {
    const jour = this.etapesDuJour(e.numeroJour);
    const i = jour.indexOf(e), j = i + sens;
    if (j < 0 || j >= jour.length) return;
    [jour[i].ordre, jour[j].ordre] = [jour[j].ordre, jour[i].ordre];
    this.p.etapes = [...this.p.etapes];
  }

  private renumeroter(jour: number) {
    this.etapesDuJour(jour).forEach((e, i) => (e.ordre = i + 1));
  }

  // ----- Points sur la carte -----
  /** Étape déjà ajoutée dont on place le point ; sinon le clic vise la prochaine étape. */
  cible: EtapeCircuit | null = null;

  get pointActivite(): PointCarte[] {
    const { latitude, longitude } = this.p;
    return latitude == null || longitude == null ? [] : [{ latitude, longitude, titre: this.p.pointRendezVous || this.p.titre || 'Activité' }];
  }

  placerActivite(position: Position | null) {
    this.p.latitude = position?.latitude ?? null;
    this.p.longitude = position?.longitude ?? null;
  }

  get pointsEtapes(): PointCarte[] {
    const etapes = [...trierEtapes(this.p.etapes), ...(this.etape.latitude != null ? [this.etape] : [])];
    return etapes.filter((e) => e.latitude != null && e.longitude != null)
      .map((e) => ({ latitude: e.latitude!, longitude: e.longitude!, titre: e.lieu || 'Nouvelle étape', sousTitre: `Jour ${e.numeroJour}` }));
  }

  viser(e: EtapeCircuit) {
    this.cible = this.cible === e ? null : e;
  }

  placerEtape(position: Position | null) {
    const e = this.cible ?? this.etape;
    e.latitude = position?.latitude ?? null;
    e.longitude = position?.longitude ?? null;
  }

  // ----- Enregistrement -----
  invalide(champ: 'titre' | 'description' | 'destination' | 'prixAdulte' | 'capaciteMax' | 'duree') {
    if (!this.tente()) return false;
    if (champ === 'duree') return this.estCircuit ? this.p.dureeJours == null : this.p.dureeMinutes == null;
    const v = this.p[champ];
    return v == null || (typeof v === 'string' && !v.trim());
  }

  /** L'administration publie directement ses propres produits (règle MS2). */
  get publicationDirecte() {
    return !this.prestataire && (!this.edition || this.p.prestataire === ADMIN_PROPRIETAIRE);
  }

  /** « Ajouter » côté admin : enregistre puis publie, sans demande de validation. */
  async ajouter() {
    this.tente.set(true);
    try {
      validerProduit(this.p, true);
    } catch (e) {
      this.erreur.set((e as Error).message);
      return;
    }
    this.erreur.set(null);
    const nouveau = !this.edition;
    const ok = await this.store.essayer(
      async () => this.store.publierProduit(await this.store.enregistrerProduit(this.p, false)),
      nouveau ? 'Produit ajouté et publié.' : 'Produit publié.',
    );
    if (ok) this.router.navigate([this.ctx.base, 'produits', this.p.idProduit]);
    else this.erreur.set(this.store.toast()?.texte ?? 'Ajout impossible.');
  }

  async enregistrer(soumettre: boolean) {
    this.tente.set(soumettre);
    try {
      validerProduit(this.p, soumettre);
    } catch (e) {
      this.erreur.set((e as Error).message);
      return;
    }
    this.erreur.set(null);
    let id = 0;
    const ok = await this.store.essayer(
      async () => (id = await this.store.enregistrerProduit(this.p, soumettre)),
      soumettre ? 'Envoyé à l’administrateur pour validation.' : this.publie ? 'Modifications enregistrées.' : 'Brouillon enregistré.',
    );
    if (ok) this.router.navigate([this.ctx.base, 'produits', id]);
  }
}
