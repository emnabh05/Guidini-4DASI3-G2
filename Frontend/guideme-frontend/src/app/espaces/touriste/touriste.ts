import { Component, computed, effect, untracked, inject, ElementRef, HostListener, ViewChild, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TouristeNav } from './touriste-nav';
import { Session } from '../../ms1-users/session';
import { Ligne, Recommandations } from '../../ms5-ai-recommendations/recommandations';
import { CatalogueStore } from '../../ms2-produit-offreTouristique/admin/catalogue.store';
import { Carte, THEMES, aTheme, cartesPubliques, correspond } from '../../ms2-produit-offreTouristique/visiteur/catalogue-public';

interface Icon { paths: string[]; }

@Component({
  selector: 'app-touriste',
  imports: [FormsModule, RouterLink, TouristeNav],
  templateUrl: './touriste.html',
  styleUrl: './touriste.scss',
})
export class Touriste {
  private readonly router = inject(Router);
  private readonly store = inject(CatalogueStore);
  @ViewChild('track') track!: ElementRef<HTMLElement>;

  /** La maquette est dessinée sur 1672 px de large : on met tout à l'échelle. */
  zoom = signal(typeof window !== 'undefined' ? window.innerWidth / 1672 : 1);
  @HostListener('window:resize') onResize() { this.zoom.set(window.innerWidth / 1672); }

  destination = '';
  activeCat = signal<string | null>(null);
  favorites = signal<Set<string>>(new Set());

  categories: { label: string; color: string; paths: string[] }[] = [
    { label: 'Culture', color: '#4b5d7a', paths: ['M3 9l9-6 9 6', 'M5 9v9M9 9v9M15 9v9M19 9v9', 'M3 21h18'] },
    { label: 'Nature', color: '#2ea44f', paths: ['M5 19C4 11 9 5 20 4c0 11-6 16-14 15z', 'M5 19c3-5 6-8 10-10'] },
    { label: 'Aventure', color: '#f26a1b', paths: ['M13 4a1.5 1.5 0 100 3', 'M9 21l2-6-3-3 3-4 4 3 3 1', 'M11 11l-3 2'] },
    { label: 'Mer & Plage', color: '#1a56db', paths: ['M3 17c3 0 3-2 6-2s3 2 6 2 3-2 6-2', 'M4 12C4 7 9 4 13 5c-3 1-4 4-3 7'] },
    { label: 'Gastronomie', color: '#d9570d', paths: ['M6 3v8a2 2 0 004 0V3', 'M8 11v10', 'M17 3c-2 2-2 6 0 8v10'] },
    { label: 'Excursions', color: '#1a56db', paths: ['M3 15V11l2-5h14l2 5v4', 'M3 15h18v3H3z', 'M7 18v2M17 18v2'] },
  ];

  trips = [
    { title: 'Visite de Carthage', date: '12 Déc 2026', people: 2, status: 'Confirmée',
      img: '/touriste/trip.jpg' },
  ];

  trust = [
    { label: 'Réservation sécurisée', paths: ['M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z', 'M8.5 12l2.5 2.5L15.5 10'] },
    { label: 'Support 24/7', paths: ['M4 14v-2a8 8 0 0116 0v2', 'M4 13h2.5v5H5a1 1 0 01-1-1zM20 13h-2.5v5H19a1 1 0 001-1z', 'M18 18c0 2-2 3-5 3'] },
    { label: 'Prestataires vérifiés', paths: ['M12 2.5l2.2 1.6 2.7-.2 1 2.5 2.3 1.5-.8 2.6.8 2.6-2.3 1.5-1 2.5-2.7-.2L12 21.5l-2.2-1.6-2.7.2-1-2.5-2.3-1.5.8-2.6-.8-2.6 2.3-1.5 1-2.5 2.7.2z', 'M12 8.5l1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.2-2.3 1.2.5-2.5-1.8-1.7 2.5-.3z'] },
    { label: 'Expériences authentiques', paths: ['M5 19C4 11 9 5 20 4c0 11-6 16-14 15z', 'M5 19c3-5 6-8 10-10'] },
  ];

  /** Produits publiés du catalogue MS2, les plus récents d'abord. */
  private readonly publies = computed(() =>
    cartesPubliques(this.store.produits(), this.store.offres())
      .filter((c) => c.type !== 'OFFRE')
      .sort((a, b) => b.creeLe.localeCompare(a.creeLe)),
  );

  private get theme() {
    return THEMES.find((t) => t.label === this.activeCat())?.cle ?? '';
  }

  private readonly session = inject(Session);
  private readonly recommandations = inject(Recommandations);
  /** Fil personnalisé de MS5 ; vide pour un visiteur ou si MS5 ne répond pas. */
  readonly fil = signal<Ligne[]>([]);

  constructor() {
    effect((annuler) => {
      this.recommandations.version();
      const id = this.idTouriste();
      if (id === null) { untracked(() => this.fil.set([])); return; }
      const appel = untracked(() => this.recommandations.fil(id).subscribe((lignes) => {
        this.fil.set(lignes);
        // Le carrousel garde sinon sur sa position la carte affichée avant le nouvel ordre.
        requestAnimationFrame(() => this.track?.nativeElement.scrollTo({ left: 0 }));
      }));
      annuler(() => appel.unsubscribe());
    });
  }

  /** Ne change pas quand le jeton est rafraîchi : le fil n'est pas rechargé pour rien. */
  private readonly idTouriste = computed(() => {
    const u = this.session.utilisateur();
    return u?.role === 'TOURISTE' ? u.id : null;
  });

  /** Sans recherche en cours, les cartes suivent l'ordre du fil ; sinon, les plus récentes d'abord. */
  get filtered(): Carte[] {
    if (!this.theme && !this.destination && this.fil().length) {
      const parId = new Map(this.publies().map((c) => [c.id, c]));
      const personnalisees = this.fil().flatMap((l) => parId.get(l.idProduit) ?? []);
      if (personnalisees.length) return personnalisees;
    }
    return this.publies().filter((c) => aTheme(c, this.theme) && correspond(c, this.destination));
  }

  raison(c: Carte): string {
    return this.fil().find((l) => l.idProduit === c.id)?.raisons ?? '';
  }

  aimer(c: Carte) {
    const ajout = !this.favorites().has(c.titre);
    this.toggleFav(c.titre);
    const id = this.idTouriste();
    if (ajout && id !== null) this.recommandations.noter(id, 'JAIME', c.id);
  }

  ouvrir(c: Carte) {
    const id = this.idTouriste();
    if (id !== null) this.recommandations.noter(id, 'VUE', c.id);
    this.router.navigateByUrl('/touriste' + c.lien.join('/'));
  }

  /** « Voir tout » conserve la catégorie choisie. */
  get filtresCatalogue() {
    return { theme: this.theme || null };
  }

  pickCat(label: string) {
    const ajout = this.activeCat() !== label;
    this.activeCat.set(ajout ? label : null);
    if (ajout) this.noterRecherche(label);
  }

  private noterRecherche(texte: string) {
    const id = this.idTouriste();
    if (id !== null && texte.trim()) this.recommandations.rechercher(id, texte.trim());
  }

  toggleFav(title: string) {
    const s = new Set(this.favorites());
    s.has(title) ? s.delete(title) : s.add(title);
    this.favorites.set(s);
  }

  scroll(dir: number) {
    const el = this.track.nativeElement;
    el.scrollBy({ left: dir * (el.clientWidth * 0.8), behavior: 'smooth' });
  }

  search() {
    this.noterRecherche(this.destination);
    this.router.navigate(['/touriste/catalogue'], {
      queryParams: { q: this.destination.trim() || null, ...this.filtresCatalogue },
    });
  }
}
