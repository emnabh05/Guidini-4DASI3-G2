import { Component, inject, input, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { NomLieu } from '../../carte/nom-lieu';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { CarteLieux, PointCarte } from '../../carte/carte-lieux';
import { LieuCarte, LieuChoisi } from '../lieu-carte/lieu-carte';
import { TYPES_ETAPE, couleurJour, dureeEtape, heureFin, iconeEtape, minutesLabel, titreEtape, typeEtapeLabel } from '../../programme/programme';
import { EtapeCircuit, Produit } from '../catalogue.model';
import { trierEtapes } from '../catalogue.store';
import { PhotoChamp } from '../photo-champ/photo-champ';

/** Programme jour par jour d'un circuit : chaque jour est une suite de segments. Modifie directement le produit reçu. */
@Component({
  selector: 'app-itineraire-editeur',
  imports: [FormsModule, NgTemplateOutlet, CarteLieux, LieuCarte, PhotoChamp],
  templateUrl: './itineraire-editeur.html',
  styleUrl: './itineraire-editeur.scss',
})
export class ItineraireEditeur {
  readonly p = input.required<Produit>();
  readonly verrouille = input(false);

  readonly types = TYPES_ETAPE;
  readonly icone = iconeEtape;
  readonly titre = titreEtape;
  readonly typeLabel = typeEtapeLabel;
  readonly duree = dureeEtape;
  readonly minutesLabel = minutesLabel;
  readonly couleur = couleurJour;

  /** Copie en cours de saisie ; `origine` est le segment modifié, ou null pour un ajout. */
  brouillon: EtapeCircuit | null = null;
  origine: EtapeCircuit | null = null;
  readonly erreur = signal<string | null>(null);
  /** Carte plein écran ouverte pour choisir le lieu du segment. */
  readonly choixLieu = signal(false);

  get jours(): number[] {
    return Array.from({ length: Math.max(this.p().dureeJours ?? 1, ...this.p().etapes.map((e) => e.numeroJour), 1) }, (_, i) => i + 1);
  }

  etapes(jour: number) {
    return trierEtapes(this.p().etapes).filter((e) => e.numeroJour === jour);
  }

  total(jour: number) {
    return this.etapes(jour).reduce((somme, e) => somme + dureeEtape(e), 0);
  }

  // ----- Placement automatique -----
  private readonly noms = inject(NomLieu);
  readonly placement = signal(false);
  readonly bilan = signal('');

  get sansPoint() { return this.p().etapes.filter((e) => e.latitude == null).length; }

  /** Place chaque segment d'après son nom de lieu, une recherche par seconde au plus (règle d'usage de Nominatim). */
  async placerTout() {
    if (this.placement()) return;
    this.placement.set(true);
    this.bilan.set('');
    const cle = (lieu: string) => lieu.trim().toLowerCase();
    const p = this.p(), introuvables: string[] = [];
    const lieux = new Map(p.etapes.filter((e) => e.latitude == null).map((e) => [cle(e.lieu), e.lieu.trim()]));
    let premiere = true;
    for (const [nom, lieu] of lieux) {
      if (!premiere) await new Promise((suite) => setTimeout(suite, 1100));
      premiere = false;
      const position = await firstValueFrom(this.noms.situer(lieu));
      if (position) p.etapes = p.etapes.map((e) => (e.latitude == null && cle(e.lieu) === nom ? { ...e, ...position } : e));
      else introuvables.push(lieu);
    }
    this.placement.set(false);
    this.bilan.set(introuvables.length ? `Introuvable : ${introuvables.join(', ')}. Placez-les avec « Modifier » puis « Choisir sur la carte ».`
      : 'Tous les segments sont placés. Vérifiez-les, puis enregistrez.');
  }

  // ----- Jours -----
  titreJour(jour: number) { return this.p().titresJours[jour - 1] ?? ''; }
  nommerJour(jour: number, titre: string) {
    this.p().titresJours = this.jours.map((j) => (j === jour ? titre : this.titreJour(j)));
  }

  ajouterJour() {
    this.p().dureeJours = this.jours.length + 1;
  }

  /** Seul un jour vide peut être retiré : aucun segment n'est perdu par erreur. */
  retirerJour(jour: number) {
    if (this.jours.length < 2 || this.etapes(jour).length) return;
    const titres = this.jours.map((j) => this.titreJour(j));
    titres.splice(jour - 1, 1);
    this.p().dureeJours = this.jours.length - 1;
    this.p().titresJours = titres;
    this.p().etapes = this.p().etapes.map((e) => (e.numeroJour > jour ? { ...e, numeroJour: e.numeroJour - 1 } : e));
    this.fermer();
  }

  deplacerJour(jour: number, sens: -1 | 1) {
    const autre = jour + sens;
    if (autre < 1 || autre > this.jours.length) return;
    const titres = this.jours.map((j) => this.titreJour(j));
    [titres[jour - 1], titres[autre - 1]] = [titres[autre - 1], titres[jour - 1]];
    this.p().titresJours = titres;
    this.p().etapes = this.p().etapes.map((e) =>
      e.numeroJour === jour ? { ...e, numeroJour: autre } : e.numeroJour === autre ? { ...e, numeroJour: jour } : e);
    this.fermer();
  }

  // ----- Segments -----
  nouveau(jour: number) {
    this.ouvrir({ numeroJour: jour, ordre: this.etapes(jour).length + 1, lieu: '', titre: '', type: 'VISITE', heureDebut: '', heureFin: '', dureeMinutes: null, distanceKm: null, description: '' }, null);
  }

  modifier(e: EtapeCircuit) {
    this.ouvrir({ ...e, dureeMinutes: dureeEtape(e) || null }, e);
  }

  private ouvrir(brouillon: EtapeCircuit, origine: EtapeCircuit | null) {
    this.brouillon = brouillon;
    this.origine = origine;
    this.erreur.set(null);
    this.choixLieu.set(false);
  }

  fermer() {
    this.brouillon = null;
    this.origine = null;
    this.erreur.set(null);
  }

  get heures() { return Math.floor((this.brouillon?.dureeMinutes ?? 0) / 60) || null; }
  get minutes() { return (this.brouillon?.dureeMinutes ?? 0) % 60 || null; }
  regler(h: number | null, m: number | null) {
    this.brouillon!.dureeMinutes = Math.max(0, (Number(h) || 0) * 60 + (Number(m) || 0)) || null;
  }

  valider() {
    const b = this.brouillon!;
    if (!b.lieu.trim()) return this.erreur.set('Indiquez le lieu de ce segment.');
    if (b.distanceKm != null && b.distanceKm < 0) return this.erreur.set('La distance ne peut pas être négative.');
    const e = { ...b, lieu: b.lieu.trim(), titre: b.titre?.trim(), heureFin: heureFin(b.heureDebut, b.dureeMinutes) };
    this.p().etapes = this.origine ? this.p().etapes.map((x) => (x === this.origine ? e : x)) : [...this.p().etapes, e];
    this.fermer();
  }

  supprimer(e: EtapeCircuit) {
    this.p().etapes = this.p().etapes.filter((x) => x !== e);
    this.etapes(e.numeroJour).forEach((x, i) => (x.ordre = i + 1));
    this.fermer();
  }

  deplacer(e: EtapeCircuit, sens: -1 | 1) {
    const jour = this.etapes(e.numeroJour);
    const autre = jour[jour.indexOf(e) + sens];
    if (!autre) return;
    [e.ordre, autre.ordre] = [autre.ordre, e.ordre];
    this.p().etapes = [...this.p().etapes];
    this.fermer();
  }

  // ----- Carte du segment -----
  /** Gardé tel quel tant que la position ne change pas : la carte ne se redessine pas à chaque frappe. */
  private dernier: { cle: string; points: PointCarte[] } = { cle: '', points: [] };
  get points(): PointCarte[] {
    const { latitude, longitude, numeroJour } = this.brouillon!;
    const cle = `${latitude},${longitude},${numeroJour}`;
    if (cle !== this.dernier.cle) {
      this.dernier = { cle, points: latitude == null || longitude == null ? [] : [{ latitude, longitude, titre: 'Segment', couleur: couleurJour(numeroJour) }] };
    }
    return this.dernier.points;
  }

  lieuChoisi(l: LieuChoisi | null) {
    this.choixLieu.set(false);
    if (l) Object.assign(this.brouillon!, { lieu: l.nom, latitude: l.latitude, longitude: l.longitude });
  }

  retirerPoint() {
    Object.assign(this.brouillon!, { latitude: null, longitude: null });
  }
}
