import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, expand, firstValueFrom, of, EMPTY, reduce } from 'rxjs';
import { MS2_URL } from '../../../ms2-produit-offreTouristique/api';
import { Router, RouterLink } from '@angular/router';
import { Session } from '../../../ms1-users/session';
import { ClocheNotifications } from '../../../ms7-complaints-notifications/cloche-notifications';

interface Compte { role: string; statut: string; dateCreation?: string }
interface Publication {
  idProduit?: number;
  idOffre?: number;
  titre: string;
  categorie?: 'ACTIVITE' | 'CIRCUIT';
  statut: string;
}
interface Reservation {
  typeReservation: 'ACTIVITE' | 'OFFRE';
  idActivite?: number;
  idOffre?: number;
  montantTotal: number;
  dateReservation: string;
  statut: 'EN_ATTENTE_PAIEMENT' | 'CONFIRMEE' | 'ANNULEE' | 'EXPIREE';
  statutPaiement?: 'EN_ATTENTE' | 'VALIDE' | 'ECHOUE' | 'REMBOURSE';
}
interface Decision { niveau: 'urgent' | 'important' | 'conseil'; titre: string; detail: string; lien?: string; action?: string }

@Component({
  selector: 'app-admin-dashboard',
  imports: [ClocheNotifications, RouterLink],
  templateUrl: './admin-dashboard.html',
  styleUrl: './admin-dashboard.scss',
})
export class AdminDashboard {
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  /** Maquette dessinée sur 1672 px de large : mise à l'échelle par `zoom`. */
  zoom = signal(typeof window !== 'undefined' ? window.innerWidth / 1672 : 1);
  @HostListener('window:resize') onResize() { this.zoom.set(window.innerWidth / 1672); }

  menuOpen = signal(false);
  active = signal('Tableau de bord');

  /** Sous-menu déroulant ouvert (label du parent) et choix courant. */
  openSub = signal<string | null>(null);
  activeSub = signal<string | null>(null);
  private readonly subItemH = 42;

  clickNav(n: { label: string; sub?: string[] }) {
    if (n.sub) {
      this.openSub.set(this.openSub() === n.label ? null : n.label);
    } else {
      this.openSub.set(null);
      this.activeSub.set(null);
    }
    this.active.set(n.label);
  }

  /** Pages du catalogue MS2 ouvertes par le sous-menu « Produits & Activités ». */
  private readonly subLinks: Record<string, string> = {
    'Activité': '/admin/catalogue/activites',
    'Circuit': '/admin/catalogue/circuits',
    'Offre touristique': '/admin/catalogue/offres',
  };

  chooseSub(parent: string, s: string) {
    this.active.set(parent);
    this.activeSub.set(s);
    const lien = this.subLinks[s];
    if (lien) this.router.navigateByUrl(lien);
  }

  /** Décalage vertical : les éléments situés sous un sous-menu ouvert descendent. */
  shift(y: number) {
    const open = this.nav.find((n) => n.label === this.openSub());
    return open?.sub && y > open.y ? open.sub.length * this.subItemH + 10 : 0;
  }
  logout() { this.session.logout(); }
  @HostListener('document:click', ['$event']) onDoc(e: Event) {
    if (!(e.target as Element).closest('.um')) this.menuOpen.set(false);
  }

  nav: { label: string; y: number; tx: number; chev?: boolean; sub?: string[]; paths: string[] }[] = [
    { label: 'Tableau de bord', y: 127, tx: 86, paths: ['M3 11l9-8 9 8', 'M5 10v11h5v-7h4v7h5V10'] },
    { label: 'Utilisateurs', y: 186, tx: 87, chev: true, paths: ['M9 11a4 4 0 100-8 4 4 0 000 8', 'M2 21c0-8 14-8 14 0', 'M17 4a4 4 0 010 7', 'M18 15c3 1 4 3 4 6'] },
    { label: 'Produits & Activités', y: 238, tx: 88, chev: true, sub: ['Activité', 'Circuit', 'Offre touristique'], paths: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5M12 12v9'] },
    { label: 'Offres', y: 291, tx: 91, paths: ['M3 12V4h8l10 10-8 8z', 'M7.5 8.5h.01'] },
    { label: 'Missions', y: 343, tx: 92, paths: ['M3 8h18v12H3z', 'M8 8V5h8v3', 'M3 13h18'] },
    { label: 'Réservations', y: 394, tx: 93, paths: ['M3 5h18v16H3z', 'M3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2M7 18h2M11 18h2'] },
    { label: 'Réclamations', y: 445, tx: 93, paths: ['M12 3L2 21h20z', 'M12 10v5M12 18h.01'] },
    { label: 'Statistiques', y: 513, tx: 94, paths: ['M4 20V14M4 20h16M9 20V9M14 20V5M19 20V11'] },
    { label: 'Paramètres', y: 562, tx: 95, paths: ['M12 15a3 3 0 100-6 3 3 0 000 6z', 'M19.4 15a1.7 1.7 0 00.3 1.9l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.9-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.9.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.9 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.9l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.9.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.9-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.9V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z'] },
  ];

  /* ===== Données réelles des microservices ; `null` = en cours de chargement ou service indisponible. ===== */
  private readonly http = inject(HttpClient);
  private readonly utilisateurs = signal<Compte[] | null>(null);
  private readonly produits = signal<Publication[] | null>(null);
  private readonly offres = signal<Publication[] | null>(null);
  private readonly reservations = signal<Reservation[] | null>(null);
  private readonly reclamations = signal<number | null>(null);
  readonly chargement = signal(true);

  readonly nomAdmin = computed(() => [this.session.utilisateur()?.prenom, this.session.utilisateur()?.nom].filter(Boolean).join(' ') || 'Admin');
  readonly prenom = computed(() => this.session.utilisateur()?.prenom || 'Admin');
  readonly aujourdhui = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  /** Période analysée, en mois (mois en cours inclus). */
  readonly periode = signal(6);
  readonly periodes = [3, 6, 12];

  constructor() { void this.actualiser(); }

  async actualiser() {
    this.chargement.set(true);
    await Promise.all([
      this.charger(`${MS2_URL}/utilisateurs`, this.utilisateurs),
      this.charger(`${MS2_URL}/produits/gestion`, this.produits),
      this.charger(`${MS2_URL}/offresTouristiques/gestion`, this.offres),
      this.charger(`${MS2_URL}/reservations`, this.reservations),
      this.compterReclamations(),
    ]);
    this.chargement.set(false);
  }

  private async charger<T>(url: string, cible: { set(v: T | null): void }) {
    cible.set(await firstValueFrom(this.http.get<T>(url).pipe(catchError(() => of(null)))));
  }

  /** MS7 pagine par 20 : on additionne les pages des réclamations encore ouvertes. */
  private async compterReclamations() {
    const page = (p: number) => this.http.get<unknown[]>(`${MS2_URL}/reclamations`, { params: { statut: 'OUVERTE', page: p } });
    let numero = 0;
    const total = page(0).pipe(
      expand((liste) => (liste.length === 20 && numero < 50 ? page(++numero) : EMPTY)),
      reduce((somme, liste) => somme + liste.length, 0),
      catchError(() => of(null)),
    );
    this.reclamations.set(await firstValueFrom(total));
  }

  readonly indisponibles = computed(() => this.chargement() ? [] : [
    this.utilisateurs() ? '' : 'comptes',
    this.produits() && this.offres() ? '' : 'catalogue',
    this.reservations() ? '' : 'réservations',
    this.reclamations() === null ? 'réclamations' : '',
  ].filter(Boolean));

  private nombre(n: number) { return n.toLocaleString('fr-FR', { maximumFractionDigits: 0 }); }
  private dinars(n: number) { return `${this.nombre(n)} DT`; }
  private pluriel(n: number, mot: string, pluriel = `${mot}s`) { return `${this.nombre(n)} ${n > 1 ? pluriel : mot}`; }

  /* ---------- Période ---------- */
  /** Premier jour du mois situé `n` mois avant le mois en cours. */
  private mois(n: number) {
    const maintenant = new Date();
    return new Date(maintenant.getFullYear(), maintenant.getMonth() - n, 1);
  }
  private entre(liste: Reservation[], debut: Date, fin?: Date) {
    return liste.filter((r) => {
      const date = new Date(r.dateReservation);
      return date >= debut && (!fin || date < fin);
    });
  }
  private paye(r: Reservation) { return r.statutPaiement === 'VALIDE' && r.statut !== 'ANNULEE'; }
  private bilan(liste: Reservation[]) {
    const payees = liste.filter((r) => this.paye(r));
    const revenu = payees.reduce((s, r) => s + Number(r.montantTotal), 0);
    return {
      revenu,
      nombre: liste.length,
      annulation: liste.length ? (liste.filter((r) => r.statut === 'ANNULEE').length / liste.length) * 100 : 0,
      panier: payees.length ? revenu / payees.length : 0,
    };
  }
  private readonly dansPeriode = computed(() => this.entre(this.reservations() ?? [], this.mois(this.periode() - 1)));

  /* ---------- Indicateurs comparés à la période précédente ---------- */
  readonly indicateurs = computed(() => {
    const liste = this.reservations();
    const p = this.periode();
    const actuel = this.bilan(this.dansPeriode());
    const avant = this.bilan(this.entre(liste ?? [], this.mois(2 * p - 1), this.mois(p - 1)));
    const indicateur = (label: string, valeur: string, a: number, b: number, hausseFavorable = true) => {
      const ecart = liste && b ? ((a - b) / b) * 100 : null;
      return {
        label,
        valeur: liste ? valeur : '—',
        ecart: ecart === null ? 'Pas encore de comparaison' : `${ecart >= 0 ? '+' : ''}${this.nombre(ecart)} % vs période précédente`,
        ton: ecart === null || ecart === 0 ? '' : ecart > 0 === hausseFavorable ? 'bon' : 'mauvais',
      };
    };
    return [
      indicateur('Revenu encaissé', this.dinars(actuel.revenu), actuel.revenu, avant.revenu),
      indicateur('Réservations', this.nombre(actuel.nombre), actuel.nombre, avant.nombre),
      indicateur('Panier moyen', this.dinars(actuel.panier), actuel.panier, avant.panier),
      indicateur('Taux d’annulation', `${this.nombre(actuel.annulation)} %`, actuel.annulation, avant.annulation, false),
    ];
  });

  /* ---------- Performance du catalogue publié sur la période ---------- */
  private readonly performance = computed(() => {
    const ligne = (p: Publication, type: string, id: number | undefined, cle: 'ACTIVITE' | 'OFFRE') => {
      const liste = this.dansPeriode().filter((r) => r.typeReservation === cle && (cle === 'OFFRE' ? r.idOffre : r.idActivite) === id);
      return { titre: p.titre, type, reservations: liste.length, revenu: this.bilan(liste).revenu };
    };
    return [
      ...(this.produits() ?? []).filter((p) => p.statut === 'PUBLIEE')
        .map((p) => ligne(p, p.categorie === 'CIRCUIT' ? 'Circuit' : 'Activité', p.idProduit, 'ACTIVITE')),
      ...(this.offres() ?? []).filter((o) => o.statut === 'PUBLIEE').map((o) => ligne(o, 'Offre', o.idOffre, 'OFFRE')),
    ].sort((a, b) => b.revenu - a.revenu || b.reservations - a.reservations);
  });
  readonly classement = computed(() => this.performance().slice(0, 5)
    .map((l) => ({ ...l, montant: this.dinars(l.revenu) })));

  /* ---------- Décisions à prendre, de la plus urgente à la moins urgente ---------- */
  readonly decisions = computed<Decision[]>(() => {
    const liste: Decision[] = [];
    const ajouter = (d: Decision) => liste.push(d);

    const reclamations = this.reclamations() ?? 0;
    if (reclamations) ajouter({ niveau: 'urgent', titre: `Traiter ${this.pluriel(reclamations, 'réclamation ouverte', 'réclamations ouvertes')}`,
      detail: 'Un client attend une réponse de l’administration.' });

    const comptes = this.utilisateurs()?.filter((u) => u.statut === 'EN_ATTENTE_VALIDATION').length ?? 0;
    if (comptes) ajouter({ niveau: 'urgent', titre: `Vérifier ${this.pluriel(comptes, 'compte professionnel', 'comptes professionnels')}`,
      detail: 'Ces inscriptions restent bloquées tant que leurs documents ne sont pas validés.' });

    const produits = this.produits()?.filter((p) => p.statut === 'EN_ATTENTE').length ?? 0;
    if (produits) ajouter({ niveau: 'urgent', titre: `Valider ${this.pluriel(produits, 'produit')}`,
      detail: 'Invisibles pour les voyageurs avant votre décision.', lien: '/admin/catalogue/activites', action: 'Examiner' });

    const offres = this.offres()?.filter((o) => o.statut === 'EN_ATTENTE').length ?? 0;
    if (offres) ajouter({ niveau: 'urgent', titre: `Valider ${this.pluriel(offres, 'offre')}`,
      detail: 'Invisibles pour les voyageurs avant votre décision.', lien: '/admin/catalogue/offres', action: 'Examiner' });

    const impayees = (this.reservations() ?? []).filter((r) => r.statut === 'EN_ATTENTE_PAIEMENT');
    if (impayees.length) ajouter({ niveau: 'important', titre: `Relancer ${this.pluriel(impayees.length, 'paiement')} en attente`,
      detail: `${this.dinars(impayees.reduce((s, r) => s + Number(r.montantTotal), 0))} non encaissés.` });

    const bilan = this.bilan(this.dansPeriode());
    if (bilan.nombre >= 5 && bilan.annulation >= 20) ajouter({ niveau: 'important', titre: 'Analyser les annulations',
      detail: `${this.nombre(bilan.annulation)} % des réservations de la période sont annulées.` });

    const sansVente = this.reservations() ? this.performance().filter((l) => !l.reservations) : [];
    if (sansVente.length) ajouter({ niveau: 'conseil',
      titre: `Promouvoir ${this.pluriel(sansVente.length, 'publication sans réservation', 'publications sans réservation')}`,
      detail: `${sansVente.slice(0, 3).map((l) => l.titre).join(', ')}. Revoir le prix, la photo ou proposer une offre.`,
      lien: '/admin/catalogue/activites', action: 'Voir le catalogue' });

    if (this.offres() && !this.offres()!.some((o) => o.statut === 'PUBLIEE')) ajouter({ niveau: 'conseil',
      titre: 'Aucune offre publiée', detail: 'Une offre groupée peut relancer les réservations.',
      lien: '/admin/catalogue/offres', action: 'Voir les offres' });

    return liste;
  });

  /* ---------- Évolution mensuelle ---------- */
  readonly evolution = computed(() => {
    const mois = Array.from({ length: this.periode() }, (_, i) => {
      const debut = this.mois(this.periode() - 1 - i);
      const bilan = this.bilan(this.entre(this.reservations() ?? [], debut, this.mois(this.periode() - 2 - i)));
      return { nom: debut.toLocaleDateString('fr-FR', { month: 'short' }), ...bilan };
    });
    const max = Math.max(1, ...mois.map((m) => m.nombre));
    return mois.map((m) => ({ nom: m.nom, nombre: m.nombre, hauteur: (m.nombre / max) * 100, detail: `${m.nombre} réservation(s), ${this.dinars(m.revenu)}` }));
  });

  /* ---------- Communauté ---------- */
  readonly comptes = computed(() => {
    const liste = this.utilisateurs() ?? [];
    return [['TOURISTE', 'Touristes'], ['PRESTATAIRE', 'Agences'], ['GUIDE', 'Guides'], ['CHAUFFEUR', 'Chauffeurs']].map(([role, label]) => {
      const n = liste.filter((u) => u.role === role).length;
      return { label, n, part: liste.length ? (n / liste.length) * 100 : 0 };
    });
  });
}
