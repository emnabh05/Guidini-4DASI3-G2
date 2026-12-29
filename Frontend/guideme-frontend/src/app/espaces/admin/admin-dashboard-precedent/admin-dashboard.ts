import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, expand, firstValueFrom, of, EMPTY, reduce } from 'rxjs';
import { MS2_URL } from '../../../ms2-produit-offreTouristique/api';
import { Router, RouterLink } from '@angular/router';
import { Theme } from '../../../core/theme/theme';
import { EntreeAdmin, LienAdmin, NAV_ADMIN } from '../admin-nav';
import { Session } from '../../../ms1-users/session';
import { ClocheNotifications } from '../../../ms7-complaints-notifications/cloche-notifications';

interface Compte { dateCreation?: string }
interface Publication {
  idProduit?: number;
  idOffre?: number;
  titre: string;
  categorie?: 'ACTIVITE' | 'CIRCUIT';
  statut: string;
  createdAt?: string;
  updatedAt?: string;
  imagePrincipale?: string;
}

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

  /** Mode sombre commun à toute l'application. */
  readonly theme = inject(Theme);

  menuOpen = signal(false);
  readonly photo = this.session.photo;
  readonly active = 'Tableau de bord';

  /** Sous-menu déroulant ouvert (label du parent). */
  openSub = signal<string | null>(null);
  private readonly subItemH = 42;

  clickNav(n: EntreeAdmin) {
    if (n.sub) this.openSub.set(this.openSub() === n.label ? null : n.label);
    else void this.router.navigateByUrl(n.link);
  }

  chooseSub(s: LienAdmin) {
    if (s.externe) window.open(s.externe, '_blank', 'noopener');
    else void this.router.navigateByUrl(s.link);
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

  /** Menu commun, placé sur la maquette (le dernier lien est sous le trait). */
  private static readonly HAUTEURS = [127, 186, 238, 291, 343, 394, 446, 514];
  readonly nav = NAV_ADMIN.map((n, i) => ({ ...n, y: AdminDashboard.HAUTEURS[i], tx: 88 }));

  /* ===== Données réelles des microservices ; `null` = en cours de chargement ou service indisponible. ===== */
  private readonly http = inject(HttpClient);
  private readonly utilisateurs = signal<Compte[] | null>(null);
  private readonly produits = signal<Publication[] | null>(null);
  private readonly offres = signal<Publication[] | null>(null);
  private readonly reservations = signal<{ dateReservation: string }[] | null>(null);
  private readonly reclamations = signal<number | null>(null);

  readonly nomAdmin = computed(() => [this.session.utilisateur()?.prenom, this.session.utilisateur()?.nom].filter(Boolean).join(' ') || 'Admin');
  readonly prenom = computed(() => this.session.utilisateur()?.prenom || 'Admin');

  constructor() {
    void this.charger(`${MS2_URL}/utilisateurs`, this.utilisateurs);
    void this.charger(`${MS2_URL}/produits/gestion`, this.produits);
    void this.charger(`${MS2_URL}/offresTouristiques/gestion`, this.offres);
    void this.charger(`${MS2_URL}/reservations`, this.reservations);
    void this.compterReclamations();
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

  /* ---------- Indicateurs ---------- */
  readonly kpis = computed(() => {
    const produits = this.produits(), offres = this.offres();
    const catalogue = produits && offres ? [...produits, ...offres] : null;
    const kpi = (x: number, w: number, icon: number, val: number, badge: number, label: string, cls: string,
      liste: unknown[] | null, dates: (string | undefined)[]) => {
      const limite = Date.now() - 30 * 24 * 3600 * 1000;
      const recents = dates.filter((date) => date && new Date(date).getTime() >= limite).length;
      return { x, w, icon, val, badge, label, cls, value: this.nombre(liste?.length), trend: recents ? `+${recents} (30 j)` : '' };
    };
    return [
      kpi(301, 326, 14, 115, 218, 'Utilisateurs', 'blue', this.utilisateurs(), (this.utilisateurs() ?? []).map((u) => u.dateCreation)),
      kpi(643, 323, 13, 114, 215, 'Produits & Offres', 'orange', catalogue, (catalogue ?? []).map((p) => p.createdAt)),
      kpi(982, 324, 13, 112, 214, 'Réservations', 'purple', this.reservations(), (this.reservations() ?? []).map((r) => r.dateReservation)),
      // MS4 ne permet pas à un administrateur de lister les missions.
      kpi(1322, 336, 15, 115, 217, 'Missions (non accessible)', 'green', null, []),
    ];
  });

  private nombre(n: number | null | undefined) {
    return n == null ? '—' : n.toLocaleString('fr-FR');
  }

  /* ---------- Réservations des 6 derniers mois (carte 578 × 266) ---------- */
  private readonly parMois = computed(() => {
    const maintenant = new Date();
    return Array.from({ length: 6 }, (_, i) => {
      const mois = new Date(maintenant.getFullYear(), maintenant.getMonth() - 5 + i, 1);
      const total = (this.reservations() ?? []).filter((r) => {
        const date = new Date(r.dateReservation);
        return date.getFullYear() === mois.getFullYear() && date.getMonth() === mois.getMonth();
      }).length;
      const nom = mois.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');
      return { nom: nom[0].toUpperCase() + nom.slice(1), total };
    });
  });
  /** Haut de l'axe : multiple de 5 supérieur au plus grand mois. */
  private readonly maximum = computed(() => Math.max(5, Math.ceil(Math.max(...this.parMois().map((m) => m.total)) / 5) * 5));
  readonly yTicks = computed(() => [5, 4, 3, 2, 1, 0].map((i) =>
    [this.nombre(this.maximum() / 5 * i), Math.round(228 - i * 30.4)] as [string, number]));
  readonly months = computed(() => this.parMois().map((m) => m.nom));
  readonly points = computed(() => this.parMois().map((m, i) =>
    [Math.round(114 + i * 85.6), Math.round(228 - (m.total / this.maximum()) * 152)]));
  readonly linePath = computed(() => this.smooth(this.points()));
  readonly areaPath = computed(() => `${this.linePath()} L542 228 L114 228 Z`);
  private smooth(p: number[][]) {
    let d = `M${p[0][0]} ${p[0][1]}`;
    const borne = (y: number) => Math.min(228, y); // la courbe ne passe jamais sous zéro
    for (let i = 0; i < p.length - 1; i++) {
      const p0 = p[i - 1] ?? p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] ?? p2;
      d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${borne(p1[1] + (p2[1] - p0[1]) / 6)} ${p2[0] - (p3[0] - p1[0]) / 6} ${borne(p2[1] - (p3[1] - p1[1]) / 6)} ${p2[0]} ${p2[1]}`;
    }
    return d;
  }

  /* ---------- Répartition du catalogue ---------- */
  readonly totalCatalogue = computed(() => (this.produits()?.length ?? 0) + (this.offres()?.length ?? 0));
  readonly parts = computed(() => {
    const produits = this.produits() ?? [];
    const total = this.totalCatalogue();
    let debut = 0;
    return [
      { nom: 'Activités', color: '#1a7cff', n: produits.filter((p) => p.categorie === 'ACTIVITE').length },
      { nom: 'Circuits', color: '#ff9500', n: produits.filter((p) => p.categorie === 'CIRCUIT').length },
      { nom: 'Offres', color: '#8b5cf6', n: this.offres()?.length ?? 0 },
    ].map((part) => {
      const longueur = total ? (part.n / total) * 420.9 : 0;
      const resultat = { color: part.color, dash: `${longueur} 420.9`, decalage: -debut,
        label: `${part.nom} (${total ? Math.round((part.n / total) * 100) : 0}%)` };
      debut += longueur;
      return resultat;
    });
  });

  /* ---------- Demandes en attente ---------- */
  private enAttente(liste: Publication[] | null) {
    return liste?.filter((p) => p.statut === 'EN_ATTENTE') ?? null;
  }
  /** Première liste qui contient vraiment des produits à valider. */
  readonly lienProduits = computed(() => {
    const attente = this.enAttente(this.produits()) ?? [];
    return attente.length && attente.every((p) => p.categorie === 'CIRCUIT') ? '/admin/catalogue/circuits' : '/admin/catalogue/activites';
  });
  readonly lienValidations = computed(() =>
    !this.enAttente(this.produits())?.length && this.enAttente(this.offres())?.length ? '/admin/catalogue/offres' : this.lienProduits());
  readonly aValider = { statut: 'EN_ATTENTE' };
  readonly demandes = computed(() => [
    { label: 'Produits à valider', lien: this.lienProduits(), filtre: this.aValider, count: this.nombre(this.enAttente(this.produits())?.length) },
    { label: 'Offres à valider', lien: '/admin/catalogue/offres', filtre: this.aValider, count: this.nombre(this.enAttente(this.offres())?.length) },
    { label: 'Réclamations ouvertes', lien: '/admin/reclamations', filtre: null, count: this.nombre(this.reclamations()) },
  ]);

  readonly validations = computed(() => [
    ...(this.enAttente(this.produits()) ?? []).map((p) => ({ ...p, genre: 'Produit' })),
    ...(this.enAttente(this.offres()) ?? []).map((p) => ({ ...p, genre: 'Offre' })),
  ].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')).slice(0, 3).map((p) => ({
    title: p.titre,
    lien: p.idProduit ? `/admin/catalogue/produits/${p.idProduit}` : '/admin/catalogue/offres',
    filtre: p.idProduit ? null : this.aValider,
    image: p.imagePrincipale || '/admin/val1.jpg',
    sub: `${p.genre} · Soumis le ${new Date(p.updatedAt ?? p.createdAt ?? Date.now()).toLocaleDateString('fr-FR')}`,
  })));

  actions = [
    { label: ['Valider', 'un produit'], primary: true, lien: '/admin/catalogue/activites', x: 22, w: 145, paths: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'M8.5 12l2.5 2.5 4.5-5'] },
    { label: ['Gérer', 'les offres'], lien: '/admin/catalogue/offres', x: 181, w: 142, paths: ['M3 12V4h8l10 10-8 8z', 'M7.5 8.5h.01'] },
    { label: ['Gérer', 'les utilisateurs'], lien: '/admin/utilisateurs', x: 338, w: 145, paths: ['M9 11a4 4 0 100-8 4 4 0 000 8', 'M2 21c0-8 14-8 14 0', 'M17 4a4 4 0 010 7', 'M18 15c3 1 4 3 4 6'] },
    { label: ['Consulter', 'les réservations'], lien: '/admin/reservations', x: 497, w: 144, paths: ['M3 5h18v16H3z', 'M3 10h18M8 3v4M16 3v4'] },
  ];
}
