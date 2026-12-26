import { Component, OnChanges, computed, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CarteLieux, PointCarte, Position } from '../../carte/carte-lieux';
import { resumeZones, zonesArrets } from '../../carte/zones';
import { ArretDepart, PointZone, Produit } from '../catalogue.model';
import { LieuCarte, LieuChoisi } from '../lieu-carte/lieu-carte';
import { PhotoChamp } from '../photo-champ/photo-champ';
import { LieuDessine, ZoneEditeur } from '../zone-editeur/zone-editeur';

/** Départ : point de rendez-vous, ou prise en charge à des arrêts précis ou dans une zone. Modifie directement le produit reçu. */
@Component({
  selector: 'app-depart-editeur',
  imports: [FormsModule, CarteLieux, LieuCarte, PhotoChamp, ZoneEditeur],
  templateUrl: './depart-editeur.html',
  styleUrl: './depart-editeur.scss',
})
export class DepartEditeur implements OnChanges {
  readonly p = input.required<Produit>();
  readonly verrouille = input(false);

  readonly dessin = signal(false);
  readonly choixRdv = signal(false);
  /** Arrêt dont la carte est ouverte ; son rang vaut le nombre d'arrêts pour un ajout. */
  readonly choixArret = signal<{ rang: number; arret: ArretDepart } | null>(null);
  readonly resumeZones = resumeZones;
  readonly avances = [0, 5, 10, 15, 20, 30, 45, 60, 90, 120];
  readonly circuit = computed(() => this.p().categorie === 'CIRCUIT');

  readonly autreRetour = linkedSignal(() => {
    const p = this.p();
    return !!p.lieuArrivee && p.lieuArrivee.trim().toLowerCase() !== (p.lieuDepart ?? '').trim().toLowerCase();
  });

  get avancesProposees() {
    const m = this.p().minutesAvance;
    return m == null || this.avances.includes(m) ? this.avances : [...this.avances, m].sort((a, b) => a - b);
  }

  choisirType(type: NonNullable<Produit['typeDepart']>) {
    this.p().typeDepart = type;
    if (type === 'PRISE_EN_CHARGE') {
      this.p().modePriseEnCharge ??= 'ZONE';
      this.p().confirmationDepart ??= 'LA_VEILLE';
    }
  }

  retour(ailleurs: boolean) {
    this.autreRetour.set(ailleurs);
    this.p().lieuArrivee = ailleurs ? '' : (this.p().lieuDepart ?? '');
  }

  changerVille(ville: string) {
    this.p().lieuDepart = ville;
    if (!this.autreRetour()) this.p().lieuArrivee = ville;
  }

  // ----- Point de rendez-vous -----
  readonly points = signal<PointCarte[]>([]);
  readonly pointsArrets = signal<PointCarte[]>([]);
  readonly zones = signal<PointZone[]>([]);

  /** Les cartes reçoivent une liste neuve seulement quand un point change. */
  private rafraichir() {
    const { latitude, longitude, pointRendezVous, arrets } = this.p();
    this.points.set(latitude == null || longitude == null ? [] : [{ latitude, longitude, titre: pointRendezVous || 'Point de départ' }]);
    this.pointsArrets.set(arrets.flatMap((a, i) => a.latitude == null || a.longitude == null ? []
      : [{ latitude: a.latitude, longitude: a.longitude, titre: a.nom || `Arrêt ${i + 1}`, sousTitre: a.heure ?? '', numero: i + 1 }]));
    this.zones.set(zonesArrets(arrets));
  }

  ngOnChanges() { this.rafraichir(); }

  placer(position: Position | null) {
    this.p().latitude = position?.latitude ?? null;
    this.p().longitude = position?.longitude ?? null;
    this.rafraichir();
  }

  // ----- Arrêts -----
  /** Un arrêt encore vide est rempli avant d'en créer un autre. */
  ajouterArretSurCarte() {
    const vide = this.p().arrets.findIndex((a) => !a.nom.trim() && a.latitude == null);
    this.ouvrirArret(vide < 0 ? this.p().arrets.length : vide);
  }

  ouvrirArret(rang: number) {
    this.choixArret.set({ rang, arret: this.p().arrets[rang] ?? { nom: '', heure: '' } });
  }

  ajouterArret() {
    this.p().arrets = [...this.p().arrets, { nom: '', heure: '' }];
  }

  retirerArret(i: number) {
    this.p().arrets = this.p().arrets.filter((_, x) => x !== i);
    this.rafraichir();
  }

  /** L'heure suit la place dans la tournée : seuls le lieu et son point sont échangés. */
  deplacerArret(i: number, sens: -1 | 1) {
    const liste = this.p().arrets.map((a) => ({ ...a })), j = i + sens;
    if (j < 0 || j >= liste.length) return;
    [liste[i], liste[j]] = [{ ...liste[j], heure: liste[i].heure }, { ...liste[i], heure: liste[j].heure }];
    this.p().arrets = liste;
    this.rafraichir();
  }

  // ----- Carte plein écran -----
  rdvChoisi(l: LieuChoisi | null) {
    this.choixRdv.set(false);
    if (!l) return;
    this.p().pointRendezVous = l.nom;
    this.placer(l);
  }

  arretChoisi(l: LieuDessine | null) {
    const choix = this.choixArret();
    this.choixArret.set(null);
    if (!l || !choix) return;
    const arrets = [...this.p().arrets];
    arrets[choix.rang] = { ...choix.arret, ...l };
    this.p().arrets = arrets;
    this.rafraichir();
  }

  // ----- Zone -----
  finDessin(zone: PointZone[] | null) {
    if (zone) this.p().zone = zone;
    this.dessin.set(false);
  }
}
