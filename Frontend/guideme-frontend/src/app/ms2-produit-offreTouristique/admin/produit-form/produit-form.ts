import { Component, computed, inject, signal } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Dialogues } from '../../../core/dialogue/dialogue.service';
import { CatalogueStore, validerProduit } from '../catalogue.store';
import { ADMIN_PROPRIETAIRE, CATALOGUE_CTX } from '../catalogue.context';
import { CategorieProduit, DIFFICULTES, LANGUES, Produit, dureeLabel, statutLabel } from '../catalogue.model';
import { DepartEditeur } from '../depart-editeur/depart-editeur';
import { ItineraireEditeur } from '../itineraire-editeur/itineraire-editeur';
import { PhotoChamp } from '../photo-champ/photo-champ';

type ClePartie = 'infos' | 'photo' | 'itineraire' | 'inclus' | 'complements' | 'depart' | 'prix' | 'verification';
interface Partie { cle: ClePartie; label: string; icone: string; }

const PARTIES: Partie[] = [
  { cle: 'infos', label: 'Infos principales', icone: 'M4 5h16v14H4zM8 9h8M8 12.5h8M8 16h5' },
  { cle: 'photo', label: 'Photo', icone: 'M4 5h16v14H4zM4 15l4-4 5 5 3-3 4 4M16.5 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0Z' },
  { cle: 'itineraire', label: 'Générateur d’itinéraire', icone: 'M12 3v18M12 5h6l2 2-2 2h-6M12 11H6l-2 2 2 2h6' },
  { cle: 'inclus', label: 'Inclus', icone: 'M5 4h14v16H5zM8.5 12l2.5 2.5 4.5-5' },
  { cle: 'complements', label: 'Infos supplémentaires', icone: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM12 11v5M12 8h.01' },
  { cle: 'depart', label: 'Lieu de rendez-vous', icone: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z' },
  { cle: 'prix', label: 'Date et prix', icone: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4' },
  { cle: 'verification', label: 'Vérification', icone: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM8.5 12l2.5 2.5 4.5-5' },
];

/**
 * Création (/produits/nouveau?categorie=) et modification (/produits/:id/modifier) d'une activité ou d'un circuit,
 * partie par partie. « ?partie= » garde la partie ouverte au rechargement.
 */
@Component({
  selector: 'app-produit-form',
  imports: [FormsModule, RouterLink, ItineraireEditeur, DepartEditeur, PhotoChamp],
  templateUrl: './produit-form.html',
  styleUrl: './produit-form.scss',
  host: { '(window:beforeunload)': 'avantDepart($event)' },
})
export class ProduitForm {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly dialogues = inject(Dialogues);
  private readonly store = inject(CatalogueStore);
  readonly ctx = inject(CATALOGUE_CTX);
  readonly prestataire = this.ctx.mode === 'prestataire';

  readonly langues = LANGUES;
  readonly difficultes = DIFFICULTES;
  readonly dureeLabel = dureeLabel;
  readonly statutLabel = statutLabel;

  p: Produit;
  readonly edition: boolean;
  readonly verrouille: boolean;
  /** Produit déjà publié, corrigé par l'administrateur : il reste publié. */
  readonly publie: boolean;
  /** Gardé pendant toute la correction : MS2 l'efface dès le premier enregistrement. */
  readonly motifRefus: string;
  readonly erreur = signal<string | null>(null);
  readonly occupe = signal(false);
  readonly partie = signal<ClePartie>('infos');
  /** État au dernier enregistrement, pour signaler les modifications en attente. */
  private enregistre: string;

  constructor() {
    const params = this.route.snapshot.queryParamMap;
    const id = Number(this.route.snapshot.paramMap.get('id'));
    const trouve = id ? this.store.produit(id) : undefined;
    // Un prestataire ne peut modifier que ses propres produits (AccesUtilisateur.proprietaire).
    const existant = trouve && (!this.prestataire || trouve.prestataire === this.ctx.proprietaire) ? trouve : undefined;
    this.edition = !!existant;
    this.p = existant ? structuredClone(existant)
      : this.store.nouveauProduit(params.get('categorie') === 'CIRCUIT' ? 'CIRCUIT' : 'ACTIVITE', this.ctx.proprietaire);
    this.publie = this.edition && !this.prestataire && this.p.statut === 'PUBLIEE';
    this.verrouille = this.edition && !this.publie && !['BROUILLON', 'REFUSEE'].includes(this.p.statut);
    this.motifRefus = this.p.statut === 'REFUSEE' ? (this.p.motifRefus ?? '') : '';
    this.enregistre = JSON.stringify(this.p);
    const demandee = params.get('partie');
    if (this.parties.some((x) => x.cle === demandee)) this.partie.set(demandee as ClePartie);
  }

  // ----- Parties et avancement -----
  get parties() {
    return this.estCircuit ? PARTIES : PARTIES.filter((x) => x.cle !== 'itineraire');
  }

  /** Ce qui manque dans une partie ; vide si elle est complète. `requis` : bloque la publication. */
  manque(cle: ClePartie): { texte: string; requis: boolean }[] {
    const p = this.p, liste: { texte: string; requis: boolean }[] = [];
    const exiger = (ok: unknown, texte: string, requis = true) => { if (!ok) liste.push({ texte, requis }); };
    switch (cle) {
      case 'infos':
        exiger(p.titre.trim(), 'le titre');
        exiger(p.destination.trim(), 'la destination');
        exiger(this.estCircuit ? p.dureeJours : p.dureeMinutes, 'la durée');
        exiger(p.capaciteMax, 'la capacité maximum');
        exiger(p.description.trim(), 'la description');
        break;
      case 'photo': exiger(p.imagePrincipale, 'une photo', false); break;
      case 'itineraire': exiger(p.etapes.length, 'au moins un segment'); break;
      case 'inclus': exiger(p.inclus?.trim(), 'ce qui est inclus', false); break;
      case 'complements':
        exiger(this.languesChoisies.length, 'une langue', false);
        exiger(p.conditions?.trim(), 'les conditions d’annulation', false);
        break;
      case 'depart':
        exiger(p.typeDepart, 'le type de départ', false);
        if (p.typeDepart === 'RENDEZ_VOUS') exiger(p.pointRendezVous?.trim(), 'l’adresse du rendez-vous', false);
        if (p.typeDepart === 'PRISE_EN_CHARGE') {
          if (p.modePriseEnCharge === 'ZONE') exiger(p.zone.some((z) => !z.exclusion), 'la zone de prise en charge');
          else exiger(p.arrets.length && p.arrets.every((a) => a.nom.trim() && a.heure), 'au moins un arrêt, chacun avec un lieu et une heure');
        }
        break;
      case 'prix': exiger(p.prixAdulte != null, 'le prix adulte'); break;
    }
    return liste;
  }

  complete(cle: ClePartie) {
    return cle === 'verification' ? this.avancement === 100 : !this.manque(cle).length;
  }

  textesManquants(cle: ClePartie) {
    return this.manque(cle).map((m) => m.texte).join(', ');
  }

  get avancement() {
    const aRemplir = this.parties.filter((x) => x.cle !== 'verification');
    return Math.round((100 * aRemplir.filter((x) => !this.manque(x.cle).length).length) / aRemplir.length);
  }

  /** Vrai s'il manque un élément obligatoire pour publier. */
  get bloque() {
    return this.parties.some((x) => this.manque(x.cle).some((m) => m.requis));
  }

  readonly rang = computed(() => this.parties.findIndex((x) => x.cle === this.partie()));

  /** Change de partie sans rien perdre : la page n'est pas rechargée. */
  ouvrir(cle: ClePartie) {
    this.partie.set(cle);
    this.erreur.set(null);
    const [chemin, requete] = this.location.path().split('?');
    const params = new URLSearchParams(requete);
    params.set('partie', cle);
    this.location.replaceState(chemin, params.toString());
    window.scrollTo({ top: 0 });
  }

  voisine(sens: -1 | 1) {
    const suivante = this.parties[this.rang() + sens];
    if (suivante) this.ouvrir(suivante.cle);
  }

  get modifie() {
    return JSON.stringify(this.p) !== this.enregistre;
  }

  avantDepart(e: BeforeUnloadEvent) {
    if (this.modifie) e.preventDefault();
  }

  /** Appelé par le routeur avant de quitter la page (voir catalogue.routes.ts). */
  peutQuitter(): boolean | Promise<boolean> {
    return !this.modifie || this.dialogues.confirmer({
      titre: 'Quitter sans enregistrer ?', message: 'Vos dernières modifications seront perdues.', bouton: 'Quitter', danger: true,
    });
  }

  // ----- Champs -----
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
      this.p.titresJours = [];
    }
  }

  // Langues (stockées "Français, Anglais" comme en base).
  get languesChoisies(): string[] {
    return (this.p.langues ?? '').split(',').map((l) => l.trim()).filter(Boolean);
  }
  basculerLangue(l: string) {
    const set = new Set(this.languesChoisies);
    set.has(l) ? set.delete(l) : set.add(l);
    this.p.langues = LANGUES.filter((x) => set.has(x)).join(', ');
  }

  // Durée d'une activité, saisie en heures + minutes.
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

  // ----- Enregistrement -----
  /** L'administration publie directement ses propres produits (règle MS2). */
  get publicationDirecte() {
    return !this.prestataire && (!this.edition || this.p.prestataire === ADMIN_PROPRIETAIRE);
  }

  /** Enregistre sans quitter le formulaire, puis passe à la partie suivante si demandé. */
  async enregistrer(continuer: boolean) {
    const suivante = continuer ? (this.parties[this.rang() + 1]?.cle ?? this.partie()) : this.partie();
    if (this.verrouille || (continuer && this.edition && !this.modifie)) { this.ouvrir(suivante); return; }
    if (!this.p.titre.trim()) {
      this.ouvrir('infos');
      this.signaler('Donnez un titre avant d’enregistrer.');
      return;
    }
    if (!(await this.envoyer(() => this.store.enregistrerProduit(this.p, false), this.publie,
      this.publie ? 'Modifications enregistrées.' : 'Brouillon enregistré.'))) return;
    this.enregistre = JSON.stringify(this.p);
    if (!this.edition) {
      // Le produit existe maintenant : la page passe à son adresse de modification.
      await this.router.navigate([this.ctx.base, 'produits', this.p.idProduit, 'modifier'], { queryParams: { partie: suivante }, replaceUrl: true });
      return;
    }
    this.p = structuredClone(this.store.produit(this.p.idProduit) ?? this.p);
    this.enregistre = JSON.stringify(this.p);
    this.ouvrir(suivante);
  }

  /** Dernière partie : soumission à l'administrateur, ou publication directe pour l'administration. */
  async finaliser() {
    const soumettre = this.prestataire;
    const ok = await this.envoyer(async () => {
      const id = await this.store.enregistrerProduit(this.p, soumettre);
      if (!soumettre) await this.store.publierProduit(id);
    }, true, soumettre ? 'Envoyé à l’administrateur pour validation.' : 'Produit publié.');
    if (!ok) return;
    this.enregistre = JSON.stringify(this.p);
    void this.router.navigate([this.ctx.base, 'produits', this.p.idProduit]);
  }

  private async envoyer(action: () => Promise<unknown>, complet: boolean, succes: string): Promise<boolean> {
    if (this.occupe()) return false;
    // On n'envoie que le mode de départ choisi ; un arrêt laissé vide est simplement ignoré.
    const mode = this.p.typeDepart === 'PRISE_EN_CHARGE' ? this.p.modePriseEnCharge : null;
    if (mode !== 'ZONE') this.p.zone = [];
    const arrets = mode === 'ARRETS' ? this.p.arrets.filter((a) => a.nom.trim() || a.heure || a.latitude != null) : [];
    if (arrets.length !== this.p.arrets.length) this.p.arrets = arrets;
    try {
      validerProduit(this.p, complet);
    } catch (e) {
      this.signaler((e as Error).message);
      return false;
    }
    this.erreur.set(null);
    this.occupe.set(true);
    const ok = await this.store.essayer(action, succes);
    this.occupe.set(false);
    if (!ok) this.signaler(this.store.toast()?.texte ?? 'Enregistrement impossible.');
    // L'état est écrit en haut du formulaire : le message flottant cacherait les boutons du bas.
    this.store.toast.set(null);
    return ok;
  }

  private signaler(message: string) {
    this.erreur.set(message);
    window.scrollTo({ top: 0 });
  }
}
