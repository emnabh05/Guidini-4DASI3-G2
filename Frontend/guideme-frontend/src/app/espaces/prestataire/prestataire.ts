import { Component, computed, inject, HostListener, resource, signal } from '@angular/core';
import { ApiMs4, statutsMission } from '../../ms4-missions-offers/api-ms4';
import { aujourdHui } from '../../ms4-missions-offers/dates-ms4';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { NavbarPrestataire } from '../../ms4-missions-offers/espace-prestataire/navbar-prestataire';
import { CatalogueStore } from '../../ms2-produit-offreTouristique/admin/catalogue.store';
import { ctxPrestataire } from '../../ms2-produit-offreTouristique/admin/catalogue.context';
import { Session } from '../../ms1-users/session';
import { ReservationsApi, ReservationResponse } from '../../ms3-reservations-payments/reservations-api';

@Component({
  selector: 'app-prestataire',
  imports: [NavbarPrestataire, CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './prestataire.html',
  styleUrl: './prestataire.scss',
})
export class Prestataire {
  private readonly router = inject(Router);
  private readonly store = inject(CatalogueStore);
  private readonly reservationsApi = inject(ReservationsApi);
  readonly reservationsChargees = signal<ReservationResponse[]>([]);
  readonly erreurReservations = signal('');

  /** Maquette dessinée sur 1672 px de large : mise à l'échelle par `zoom`. */
  zoom = signal(typeof window !== 'undefined' ? window.innerWidth / 1672 : 1);
  @HostListener('window:resize') onResize() { this.zoom.set(window.innerWidth / 1672); }

  private readonly ctx = ctxPrestataire(inject(Session));
  get agency() { return this.ctx.proprietaire; }

  constructor() {
    this.reservationsApi.listerPourPrestataire().subscribe({
      next: (reservations) => { this.reservationsChargees.set(reservations); this.erreurReservations.set(''); },
      error: () => this.erreurReservations.set('Impossible de charger les réservations de votre agence.'),
    });
  }

  /** Catalogue MS2 de l'agence connectée (produits et offres dont elle est propriétaire). */
  readonly mesProduits = computed(() => this.store.produits().filter((p) => p.prestataire === this.agency && p.statut !== 'ARCHIVEE'));
  readonly mesOffres = computed(() => this.store.offres().filter((o) => o.prestataire === this.agency && o.statut !== 'ARCHIVEE'));
  /** Éléments refusés par l'administration : à corriger puis à soumettre de nouveau. */
  readonly aCorriger = computed(
    () => this.mesProduits().filter((p) => p.statut === 'REFUSEE').length + this.mesOffres().filter((o) => o.statut === 'REFUSEE').length,
  );

  readonly reservations = computed(() => this.reservationsChargees().slice(0, 2).map((reservation) => {
    const offre = reservation.idOffre == null ? undefined : this.store.offres().find((item) => item.idOffre === reservation.idOffre);
    const produit = reservation.idActivite == null ? undefined : this.store.produit(reservation.idActivite);
    const participants = (reservation.participants ?? []).map((nom) => nom.trim()).filter(Boolean);
    const statut = reservation.statut === 'CONFIRMEE' ? 'Confirmée'
      : reservation.statut === 'EN_ATTENTE_PAIEMENT' ? 'En attente de paiement'
        : reservation.statut === 'ANNULEE' ? 'Annulée' : 'Expirée';
    return {
      id: reservation.idReservation,
      title: offre?.titre || produit?.titre || (reservation.idOffre ? `Offre #${reservation.idOffre}` : `Activité #${reservation.idActivite}`),
      date: reservation.dateExperience,
      people: participants.length
        ? participants.join(' · ')
        : `Noms non renseignés · ${reservation.nombrePlaces} voyageur${reservation.nombrePlaces === 1 ? '' : 's'}`,
      price: reservation.montantTotal,
      status: statut,
      cls: reservation.statut === 'CONFIRMEE' ? 'ok' : reservation.statut === 'EN_ATTENTE_PAIEMENT' ? 'wait' : 'cancel',
      img: produit?.imagePrincipale || '/prestataire/res1.jpg',
    };
  }));

  /** Raccourcis vers les pages du catalogue MS2 (les autres tuiles relèvent d'autres microservices). */
  ouvrir(a: { link?: string; query?: Record<string, string> }) {
    if (a.link) this.router.navigate([a.link], { queryParams: a.query });
  }

  /** Produits et Offres viennent du catalogue MS2 ; les autres indicateurs relèvent d'autres microservices. */
  readonly kpis = computed(() => [
    { x: 35, w: 320, icon: 18, val: 108, badge: 227, value: String(this.reservationsChargees().length), label: 'Réservations', trend: '', cls: 'blue', link: '/prestataire/reservations' },
    { x: 374, w: 298, icon: 18, val: 109, badge: 206, value: String(this.mesProduits().length), label: 'Produits', trend: '', cls: 'orange', link: '/prestataire/produits' },
    { x: 690, w: 298, icon: 18, val: 110, badge: 207, value: String(this.mesOffres().length), label: 'Offres', trend: '', cls: 'purple', link: '/prestataire/offres' },
    { x: 1009, w: 309, icon: 19, val: 109, badge: 211, value: this.missions.hasValue() ? String(this.missions.value().length) : '—', label: 'Missions', trend: '', cls: 'blue', link: '/prestataire/missions' },
    { x: 1337, w: 306, icon: 18, val: 116, badge: 0, value: '12 450 DT', label: 'Revenus', trend: '', cls: 'orange', link: '' },
  ]);

  private readonly ms4 = inject(ApiMs4);
  readonly missions = resource({ loader: () => this.ms4.missions() });
  readonly offresPro = resource({ loader: () => this.ms4.offres() });
  readonly voirOffres = signal(false);
  readonly chemin = computed(() => this.voirOffres() ? '/prestataire/offres-pro' : '/prestataire/missions');
  readonly apercu = computed(() => {
    const jour = aujourdHui();
    if (this.voirOffres()) {
      if (!this.offresPro.hasValue()) return [];
      return this.offresPro.value().filter(o => o.statut === 'PUBLIEE' && o.disponibleAu >= jour)
        .sort((a, b) => a.disponibleDu.localeCompare(b.disponibleDu) || b.id - a.id)
        .map(o => ({ id: o.id, titre: o.services, debut: o.disponibleDu, fin: o.disponibleAu,
          statut: o.typePrestation === 'GUIDE' ? 'Guide' : 'Chauffeur', classe: 'run' }));
    }
    if (!this.missions.hasValue()) return [];
    return this.missions.value().filter(m => m.dateFin >= jour && !['TERMINEE', 'ANNULEE'].includes(m.statut))
      .sort((a, b) => a.dateDebut.localeCompare(b.dateDebut) || b.id - a.id)
      .map(m => ({ id: m.id, titre: m.titre, debut: m.dateDebut, fin: m.dateFin,
        statut: statutsMission[m.statut], classe: m.statut === 'BROUILLON' ? 'wait' : m.statut === 'ATTRIBUEE' ? 'ok' : 'run' }));
  });

  @HostListener('window:focus')
  actualiserMs4() {
    this.missions.reload();
    this.offresPro.reload();
  }

  actions: { label: string[]; primary?: boolean; link?: string; query?: Record<string, string>; paths: string[] }[] = [
    { label: ['Ajouter', 'un produit'], primary: true, link: '/prestataire/produits/nouveau', paths: ['M12 3v18M3 12h18'] },
    { label: ['Créer', 'une offre'], link: '/prestataire/offres/nouvelle', paths: ['M12 3l9 5-9 5-9-5z', 'M3 12.5l9 5 9-5', 'M3 17l9 5 9-5'] },
    { label: ['Publier', 'une mission'], link: '/prestataire/missions', query: { action: 'creer' }, paths: ['M3 8h18v12H3z', 'M8 8V5h8v3', 'M3 13h18M11 13v2h2v-2'] },
    { label: ['Consulter', 'mes réservations'], link: '/prestataire/reservations', paths: ['M3 5h18v16H3z', 'M3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2M7 18h2M11 18h2'] },
  ];

  /** Répartition activités / circuits / offres de l'agence (anneau : circonférence 2π × 73). */
  private static readonly CIRC = 2 * Math.PI * 73;
  readonly repartition = computed(() => {
    const parts = [
      { nom: 'Activités', n: this.mesProduits().filter((p) => p.categorie === 'ACTIVITE').length, color: '#1a7cff' },
      { nom: 'Circuits', n: this.mesProduits().filter((p) => p.categorie === 'CIRCUIT').length, color: '#ff9500' },
      { nom: 'Offres', n: this.mesOffres().length, color: '#8b5cf6' },
    ];
    const total = parts.reduce((s, p) => s + p.n, 0);
    let debut = 0;
    return parts.map((p) => {
      const part = total ? p.n / total : 0;
      const longueur = part * Prestataire.CIRC;
      const seg = { label: `${p.nom} (${Math.round(part * 100)}%)`, color: p.color, dash: `${longueur} ${Prestataire.CIRC}`, offset: -debut };
      debut += longueur;
      return seg;
    });
  });

  /* ---- Graphique : coordonnées locales à la carte (672 × 270) ---- */
  yTicks = [30, 25, 20, 15, 10, 5, 0].map((v, i) => ({ v, y: 76 + i * 25.5 }));
  months = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin'];
  points = [[113, 204], [218, 168], [318, 180], [416, 129], [519, 140], [624, 103]];

  get linePath() { return this.smooth(this.points); }
  get areaPath() { return `${this.linePath} L624 229 L113 229 Z`; }

  private smooth(p: number[][]) {
    let d = `M${p[0][0]} ${p[0][1]}`;
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] ?? p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] ?? p2;
      const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
      const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
      d += ` C${c1x} ${c1y} ${c2x} ${c2y} ${p2[0]} ${p2[1]}`;
    }
    return d;
  }
}
