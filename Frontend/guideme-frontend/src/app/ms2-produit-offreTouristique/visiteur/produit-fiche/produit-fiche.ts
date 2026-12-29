import { Component, computed, effect, inject, input, linkedSignal, resource, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { DomSanitizer } from '@angular/platform-browser';
import { Session } from '../../../ms1-users/session';
import { Recommandations } from '../../../ms5-ai-recommendations/recommandations';
import { ReservationDialog } from '../../../ms3-reservations-payments/reservation-dialog';
import { Produit, dureeLabel } from '../../admin/catalogue.model';
import { CatalogueStore, trierEtapes } from '../../admin/catalogue.store';
import { offreVisible, produitVisible, espace } from '../catalogue-public';
import { CarteLieux, PointCarte, lienItineraire } from '../../carte/carte-lieux';
import { pointsApproches } from '../../carte/points-approches';
import { lienTrajet } from '../../carte/lien-trajet';
import { QrCarte } from '../../carte/qr-carte';
import { couleurJour, iconeEtape, titreEtape } from '../../programme/programme';
import { ProgrammeCircuit } from '../programme-circuit/programme-circuit';
import { MeteoService } from '../meteo/meteo.service';
import { MeteoProduit } from '../meteo/meteo-produit';
import { DepartInfos, departSurCarte } from '../depart-infos/depart-infos';

/** Icônes au trait (tracés SVG 24 × 24). */
const ICONES = {
  date: 'M8 3v4M16 3v4M4 10h16M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z',
  duree: 'M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z',
  lieu: 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z',
  groupe: 'M15.5 20v-1.5a4 4 0 0 0-4-4h-4a4 4 0 0 0-4 4V20M13 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM20.5 20v-1.5a4 4 0 0 0-3-3.9M15.5 4.2a3.5 3.5 0 0 1 0 6.6',
  langues: 'M20 11.5a7.5 7.5 0 0 1-11 6.6L4 19.5l1.4-4.6A7.5 7.5 0 1 1 20 11.5Z',
  niveau: 'M3 19 9.5 7l4 7 2-3L21 19Z',
};

/** Texte saisi librement → liste : une ligne, un point-virgule ou une virgule (hors parenthèses) par élément. */
const enListe = (texte?: string) => (texte ?? '').split(/[\n;]+|,\s+(?![^(]*\))/).map((t) => t.replace(/^[\s•\-–]+/, '').trim()).filter(Boolean);

const FORMAT_DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });

/** Date de l'activité, ou du départ au retour pour un circuit. Sans date fixée, le touriste la choisit en réservant. */
function dateLabel(p: Produit) {
  if (!p.datePrevue) return 'À choisir à la réservation';
  const debut = new Date(`${p.datePrevue}T00:00`);
  const fin = new Date(debut);
  if (p.categorie === 'CIRCUIT') fin.setDate(fin.getDate() + (p.dureeJours || 1) - 1);
  return FORMAT_DATE.formatRange(debut, fin);
}

/** /catalogue/produits/:id : fiche publique (produits publiés seulement). */
@Component({
  selector: 'app-produit-fiche',
  imports: [NgTemplateOutlet, RouterLink, CarteLieux, QrCarte, ProgrammeCircuit, DepartInfos, MeteoProduit, ReservationDialog],
  templateUrl: './produit-fiche.html',
  styleUrl: './produit-fiche.scss',
})
export class ProduitFiche {
  private readonly store = inject(CatalogueStore);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly villes = inject(MeteoService);
  private readonly session = inject(Session);
  /** Seul un touriste connecté va directement à la réservation. */
  readonly touriste = computed(() => this.session.utilisateur()?.role === 'TOURISTE');
  readonly base = espace(inject(Router).currentNavigation()?.finalUrl?.toString() ?? inject(Router).url);
  readonly id = input.required<string>();

  readonly p = computed(() => {
    const p = this.store.produit(Number(this.id()));
    return produitVisible(p) ? p : undefined;
  });

  private readonly recommandations = inject(Recommandations);
  private readonly idVu = computed(() => (this.p() ? Number(this.id()) : null));

  constructor() {
    // Une fiche ouverte par un touriste compte comme une vue pour ses recommandations (MS5).
    effect(() => {
      const idProduit = this.idVu();
      if (idProduit !== null && this.recommandations.idTouriste() !== null) {
        untracked(() => this.recommandations.noter('VUE', { idProduit }));
      }
    });
  }

  readonly duree = computed(() => (this.p() ? dureeLabel(this.p()!) : ''));

  readonly icones = ICONES;

  /** Vrai quand la météo d'au moins un lieu est affichée. */
  readonly meteo = linkedSignal({ source: () => this.id(), computation: () => false });

  /** Repères affichés sous la description. */
  readonly reperes = computed(() => {
    const p = this.p();
    if (!p) return [];
    return [
      { icone: ICONES.date, nom: 'Date', valeur: dateLabel(p) },
      { icone: ICONES.duree, nom: 'Durée', valeur: this.duree() },
      { icone: ICONES.groupe, nom: 'Groupe', valeur: p.capaciteMax ? `${p.capaciteMin ?? 1} à ${p.capaciteMax} pers.` : '' },
      { icone: ICONES.langues, nom: 'Langues', valeur: p.langues },
      { icone: ICONES.niveau, nom: 'Niveau', valeur: p.niveauDifficulte },
    ].filter((r) => r.valeur);
  });

  readonly inclus = computed(() => enListe(this.p()?.inclus));
  readonly nonInclus = computed(() => enListe(this.p()?.nonInclus));

  /** Description trop longue pour l'en-tête : le texte complet a sa propre section. */
  readonly descriptionLongue = computed(() => (this.p()?.description?.length ?? 0) > 260);

  /** Étapes dans l'ordre du programme ; aucune si le prestataire a choisi de le cacher. */
  readonly etapes = computed(() => (this.p()?.afficherItineraire === false ? [] : trierEtapes(this.p()?.etapes ?? [])));

  /** Jours placés sur la carte, pour sa légende. */
  readonly joursPlaces = computed(() => [...new Set(this.points().length ? this.etapes().filter((e) => e.latitude != null).map((e) => e.numeroJour) : this.approches().map((a) => this.etapes()[a.etapes[0]]?.numeroJour ?? 1))]);
  readonly couleur = couleurJour;

  /** La carte des lieux est inutile si celle du départ montre déjà tout. */
  readonly parcoursVisible = computed(() => {
    const p = this.p();
    return !!p && (this.etapes().length > 0 || !departSurCarte(p) || (p.typeDepart === 'PRISE_EN_CHARGE' && p.latitude != null));
  });

  /** Étape mise en avant sur la carte (null : tout le parcours). Remis à zéro d'un produit à l'autre. */
  readonly choisi = linkedSignal({ source: () => this.id(), computation: (): number | null => null });
  readonly itineraire = lienItineraire;

  /** Activité : son point. Circuit : les étapes placées, numérotées comme dans le programme. */
  readonly points = computed<PointCarte[]>(() => {
    const p = this.p();
    if (!p) return [];
    if (p.categorie === 'CIRCUIT' && this.etapes().length) {
      return this.etapes().flatMap((e, i) => e.latitude == null || e.longitude == null ? []
        : [{ latitude: e.latitude, longitude: e.longitude, titre: titreEtape(e), sousTitre: `Jour ${e.numeroJour} · ${e.lieu}`, numero: i + 1, couleur: couleurJour(e.numeroJour), icone: iconeEtape(e) }]);
    }
    if (p.latitude == null || p.longitude == null) return [];
    return [{ latitude: p.latitude, longitude: p.longitude, titre: p.pointRendezVous || p.titre, sousTitre: p.adresse || p.destination }];
  });

  /** Rien n'est placé : les villes sont cherchées d'après leur nom. */
  readonly recherche = resource({
    params: () => (this.p() && !this.points().length && this.parcoursVisible() ? Number(this.id()) : undefined),
    loader: ({ params }) => this.villes.produit(params),
  });
  readonly approches = computed(() => {
    const p = this.p();
    return p && !this.points().length ? pointsApproches(p, this.etapes(), this.recherche.value() ?? []) : [];
  });
  readonly surCarte = computed<PointCarte[]>(() => (this.points().length ? this.points() : this.approches()));
  /** Nombre d'étapes du programme visibles sur la carte. */
  readonly etapesPlacees = computed(() => (this.points().length || this.approches().reduce((n, a) => n + a.etapes.length, 0)));
  /** Vrai quand la vraie route remplace les pointillés. */
  readonly route = linkedSignal({ source: () => this.surCarte(), computation: () => false });

  /** Rang du marqueur de l'étape choisie, s'il est placé. */
  readonly centre = computed(() => {
    const choisi = this.choisi();
    const rang = choisi === null ? -1 : this.points().length ? this.points().findIndex((point) => point.numero === choisi + 1)
      : this.approches().findIndex((a) => a.etapes.includes(choisi));
    return rang < 0 ? null : rang;
  });

  /** Sans point placé : les lieux écrits, un par étape pour un circuit (sans répétition consécutive). */
  readonly lieuxApproches = computed(() => {
    const p = this.p();
    if (!p) return [];
    const etapes = this.etapes().map((e) => e.lieu.trim());
    const lieux = etapes.filter((lieu, i) => lieu && lieu.toLowerCase() !== etapes[i - 1]?.toLowerCase());
    if (lieux.length) return lieux;
    return [[p.adresse || p.pointRendezVous || p.lieuDepart, p.destination].filter(Boolean).join(', ')];
  });

  /** Étape choisie : elle seule. Sinon Google Maps trace l'itinéraire d'un lieu à l'autre. */
  private readonly requeteCarte = computed(() => {
    const choisi = this.choisi();
    const lieux = choisi === null ? this.lieuxApproches() : [this.etapes()[choisi].lieu];
    const [depart, ...suite] = lieux.map((lieu) => encodeURIComponent(`${lieu}, Tunisie`));
    return suite.length ? `saddr=${depart}&daddr=${suite.join('+to:')}` : `q=${depart}&z=11`;
  });
  readonly lienApproche = computed(() => `https://www.google.com/maps?${this.requeteCarte()}`);
  /** Adresse de confiance : domaine fixe, et les textes saisis sont encodés. */
  readonly carteApprochee = computed(() => this.sanitizer.bypassSecurityTrustResourceUrl(`${this.lienApproche()}&hl=fr&output=embed`));

  /** Lien du QR code : l'étape choisie, sinon tout le trajet ; pour une activité, la route depuis la position du touriste. */
  readonly lienTelephone = computed(() => {
    const points = this.points();
    const centre = this.centre();
    const choisi = this.choisi();
    if (points.length && !this.etapes().length) return lienItineraire(points[0]);
    if (points.length) return lienTrajet((centre === null ? points : [points[centre]]).map((point) => `${point.latitude},${point.longitude}`));
    return lienTrajet((choisi === null ? this.lieuxApproches() : [this.etapes()[choisi].lieu]).map((lieu) => `${lieu}, Tunisie`));
  });

  choisir(i: number) {
    this.choisi.set(this.choisi() === i ? null : i);
    document.querySelector('app-carte-lieux, .carte-approchee')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  aller(section: string) {
    document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  readonly offres = computed(() => this.store.offres().filter((o) => offreVisible(o) && o.produitIds.includes(Number(this.id()))));
}
