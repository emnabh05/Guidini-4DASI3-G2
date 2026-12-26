import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { catchError, expand, firstValueFrom, of, EMPTY, reduce } from 'rxjs';
import { MS2_URL } from '../../../ms2-produit-offreTouristique/api';
import { Router, RouterLink } from '@angular/router';
import { Theme } from '../../../core/theme/theme';
import { AGENDA_GOOGLE } from '../../../ms2-produit-offreTouristique/admin/agenda-google';
import { Session } from '../../../ms1-users/session';
import { ClocheNotifications } from '../../../ms7-complaints-notifications/cloche-notifications';

interface Compte { dateCreation?: string }
interface Publication {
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
protected readonly session = inject(Session);
  private readonly router = inject(Router);

  /** Maquette dessinée sur 1672 px de large : mise à l'échelle par `zoom`. */
  zoom = signal(typeof window !== 'undefined' ? window.innerWidth / 1672 : 1);
  @HostListener('window:resize') onResize() { this.zoom.set(window.innerWidth / 1672); }

  /** Mode sombre commun à toute l'application. */
  readonly theme = inject(Theme);

  menuOpen = signal(false);
  photoProfil = signal<string | null>(null);
  active = signal('Tableau de bord');

  /** Sous-menu déroulant ouvert (label du parent) et choix courant. */
  openSub = signal<string | null>(null);
  activeSub = signal<string | null>(null);
  private readonly subItemH = 42;

  clickNav(n: { label: string; sub?: string[] }) {
     if (n.label === 'Utilisateurs') { this.router.navigateByUrl('/admin/utilisateurs'); return; }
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
    if (s === 'Calendrier') {
      window.open(AGENDA_GOOGLE, '_blank', 'noopener');
      return;
    }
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
    { label: 'Produits & Activités', y: 238, tx: 88, chev: true, sub: ['Activité', 'Circuit', 'Offre touristique', 'Calendrier'], paths: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5M12 12v9'] },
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
        this.http.get<{ idUtilisateur: number }>('/api/utilisateurs/moi').subscribe({
      next: (moi) => this.http.get<{ photo: string | null }>(`/api/utilisateurs/${moi.idUtilisateur}/photo`).subscribe({
        next: (r) => this.photoProfil.set(r.photo),
        error: () => this.photoProfil.set(null),
      }),
      error: () => this.photoProfil.set(null),
    });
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
  readonly demandes = computed(() => [
    { label: 'Produits à valider', count: this.nombre(this.enAttente(this.produits())?.length) },
    { label: 'Offres à valider', count: this.nombre(this.enAttente(this.offres())?.length) },
    { label: 'Réclamations ouvertes', count: this.nombre(this.reclamations()) },
  ]);

  readonly validations = computed(() => [
    ...(this.enAttente(this.produits()) ?? []).map((p) => ({ ...p, genre: 'Produit' })),
    ...(this.enAttente(this.offres()) ?? []).map((p) => ({ ...p, genre: 'Offre' })),
  ].sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')).slice(0, 3).map((p) => ({
    title: p.titre,
    image: p.imagePrincipale || '/admin/val1.jpg',
    sub: `${p.genre} · Soumis le ${new Date(p.updatedAt ?? p.createdAt ?? Date.now()).toLocaleDateString('fr-FR')}`,
  })));

  actions = [
    { label: ['Valider', 'un produit'], primary: true, x: 22, w: 145, paths: ['M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z', 'M8.5 12l2.5 2.5 4.5-5'] },
    { label: ['Gérer', 'les missions'], x: 181, w: 142, paths: ['M3 8h18v12H3z', 'M8 8V5h8v3', 'M3 13h18'] },
    { label: ['Gérer', 'les utilisateurs'], x: 338, w: 145, paths: ['M9 11a4 4 0 100-8 4 4 0 000 8', 'M2 21c0-8 14-8 14 0', 'M17 4a4 4 0 010 7', 'M18 15c3 1 4 3 4 6'] },
    { label: ['Consulter', 'les rapports'], x: 497, w: 144, paths: ['M4 20V14M4 20h16M9 20V9M14 20V5M19 20V11'] },
  ];
}
