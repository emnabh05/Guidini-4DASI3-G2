import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MS2_URL } from '../api';
import { OffreApi, ProduitApi, versOffre, versProduit } from '../admin/catalogue.store';
import { Carte, TypeCarte, carteOffre, carteProduit, offreVisible, produitVisible } from './catalogue-public';

/** Critères de la page /catalogue, envoyés tels quels à MS2 (GET /produits/recherche et /offresTouristiques/recherche). */
export interface FiltresCatalogue {
  q: string;
  /** PRODUIT : activités et circuits ensemble, sans les offres. */
  type: TypeCarte | 'TOUS' | 'PRODUIT';
  theme: string;
  prixMax: number | null;
  voyageurs: number | null;
  date: string;
  difficulte: string;
  langue: string;
  tri: string;
}

export interface ResultatRecherche {
  cartes: Carte[];
  total: number;
  /** Nombre de pages (le plus grand des deux : produits ou offres). */
  pages: number;
}

interface PageMs2<T> { content: T[]; page: number; size: number; totalElements: number; totalPages: number }

export const TAILLE_PAGE = 12;

/** Mots-clés de chaque thème (avec et sans accents : MS2 cherche le texte tel qu'il est enregistré). */
const MOTS_THEMES: Record<string, string[]> = {
  culture: ['culture', 'culturel', 'culturelle', 'histoire', 'historique', 'atelier'],
  nature: ['nature', 'randonnée', 'randonnee', 'forêt', 'foret'],
  aventure: ['aventure', 'désert', 'desert', 'randonnée', 'randonnee', 'quad'],
  mer: ['plage', 'mer', 'plongée', 'plongee'],
  gastronomie: ['gastronomie', 'cuisine', 'dégustation', 'degustation'],
  excursions: ['excursion', 'balade', 'visite', 'circuit'],
};

const TRIS: Record<string, string> = { recent: 'createdAt,desc', 'prix-asc': 'prix,asc', 'prix-desc': 'prix,desc' };

/** Recherche paginée côté serveur : le navigateur ne reçoit que la page demandée. */
@Injectable({ providedIn: 'root' })
export class CatalogueRecherche {
  private readonly http = inject(HttpClient);

  async rechercher(f: FiltresCatalogue, page: number): Promise<ResultatRecherche> {
    const produits = f.type === 'OFFRE' ? null : this.page<ProduitApi>('/produits/recherche', this.params(f, page, false));
    const offres = f.type === 'ACTIVITE' || f.type === 'CIRCUIT' || f.type === 'PRODUIT' ? null : this.page<OffreApi>('/offresTouristiques/recherche', this.params(f, page, true));
    const [p, o] = await Promise.all([produits, offres]);

    const cartes = [
      ...(p?.content ?? []).map(versProduit).filter(produitVisible).map(carteProduit),
      ...(o?.content ?? []).map((offre) => {
        const inclus = offre.produits.map(versProduit);
        const converti = versOffre(offre);
        return offreVisible(converti) ? carteOffre(converti, inclus) : null;
      }).filter((c): c is Carte => c !== null),
    ];
    // Produits et offres arrivent de deux listes déjà triées : on les entrelace dans le même ordre.
    const prix = (c: Carte, defaut: number) => c.prix ?? defaut;
    if (f.tri === 'prix-asc') cartes.sort((a, b) => prix(a, Infinity) - prix(b, Infinity));
    else if (f.tri === 'prix-desc') cartes.sort((a, b) => prix(b, -1) - prix(a, -1));
    else cartes.sort((a, b) => b.creeLe.localeCompare(a.creeLe));

    return {
      cartes,
      total: (p?.totalElements ?? 0) + (o?.totalElements ?? 0),
      pages: Math.max(p?.totalPages ?? 0, o?.totalPages ?? 0),
    };
  }

  private page<T>(chemin: string, params: HttpParams) {
    return firstValueFrom(this.http.get<PageMs2<T>>(MS2_URL + chemin, { params }));
  }

  private params(f: FiltresCatalogue, page: number, offres: boolean) {
    let p = new HttpParams().set('page', page).set('size', TAILLE_PAGE).set('sort', TRIS[f.tri] ?? TRIS['recent']);
    const q = f.q.trim();
    if (q) p = p.set('q', q);
    if (!offres && (f.type === 'ACTIVITE' || f.type === 'CIRCUIT')) p = p.set('categorie', f.type);
    if (f.prixMax != null && `${f.prixMax}` !== '') p = p.set('prixMax', Number(f.prixMax));
    if (f.voyageurs) p = p.set('voyageurs', Number(f.voyageurs));
    if (f.difficulte) p = p.set('difficulte', f.difficulte);
    if (f.langue) p = p.set('langue', f.langue);
    if (f.theme && MOTS_THEMES[f.theme]) p = p.set('mots', MOTS_THEMES[f.theme].join(','));
    if (offres && f.date) p = p.set('date', f.date);
    return p;
  }
}
