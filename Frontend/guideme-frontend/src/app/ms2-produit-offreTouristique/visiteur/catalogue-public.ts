import { OffreProduit, Produit, dureeLabel } from '../admin/catalogue.model';

/** Ce que voit un visiteur : uniquement les produits et offres publiés (comme GET /api/produits et /api/offresTouristiques). */

export type TypeCarte = 'ACTIVITE' | 'CIRCUIT' | 'OFFRE';

export interface Carte {
  type: TypeCarte;
  id: number;
  titre: string;
  lieu: string;
  info: string;
  description?: string;
  image?: string;
  prix: number | null;
  lien: (string | number)[];
  creeLe: string;
  /** Textes normalisés utilisés par la recherche et les thèmes. */
  recherche: string;
  themes: string;
  capacite: number | null;
  difficultes: string[];
  langues: string[];
  dateDebut?: string;
  dateFin?: string;
  /** Circuit : le premier lieu de chaque jour. */
  etapes?: { jour: number; lieu: string }[];
}

export const THEMES = [
  { cle: 'culture', label: 'Culture', mots: ['culture', 'culturel', 'culturelle', 'histoire', 'historique', 'atelier'] },
  { cle: 'nature', label: 'Nature', mots: ['nature', 'randonnee', 'foret'] },
  { cle: 'aventure', label: 'Aventure', mots: ['aventure', 'desert', 'randonnee', 'quad'] },
  { cle: 'mer', label: 'Mer & Plage', mots: ['plage', 'mer', 'plongee'] },
  { cle: 'gastronomie', label: 'Gastronomie', mots: ['gastronomie', 'cuisine', 'degustation'] },
  { cle: 'excursions', label: 'Excursions', mots: ['excursion', 'balade', 'visite', 'circuit'] },
];

/** Minuscules sans accents : « Aïn » et « ain » se valent. */
export const normaliser = (t: string | undefined) => (t ?? '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** « Tunis & Carthage » cherche Tunis OU Carthage. */
export function correspond(c: Carte, recherche: string) {
  const termes = normaliser(recherche).split('&').map((t) => t.trim()).filter(Boolean);
  return !termes.length || termes.some((t) => c.recherche.includes(t));
}

export function aTheme(c: Carte, cle: string) {
  const theme = THEMES.find((t) => t.cle === cle);
  return !theme || theme.mots.some((m) => new RegExp(`\\b${m}\\b`).test(c.themes));
}

const aujourdhui = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const produitVisible = (p: Produit | undefined) => p?.statut === 'PUBLIEE';

/** Une offre publiée disparaît quand sa date de fin est passée. */
export const offreVisible = (o: OffreProduit | undefined) => o?.statut === 'PUBLIEE' && (!o.dateFin || o.dateFin >= aujourdhui());

const langues = (p: Produit) => (p.langues ?? '').split(',').map((l) => l.trim()).filter(Boolean);

export function carteProduit(p: Produit): Carte {
  return {
    type: p.categorie, id: p.idProduit, titre: p.titre, lieu: p.destination, info: dureeLabel(p), description: p.description, image: p.imagePrincipale,
    prix: p.prixAdulte ?? null, lien: ['/catalogue/produits', p.idProduit], creeLe: p.createdAt,
    recherche: normaliser([p.titre, p.destination, p.adresse, p.sousCategorie, p.lieuDepart, p.lieuArrivee].join(' ')),
    themes: normaliser([p.titre, p.sousCategorie].join(' ')),
    capacite: p.capaciteMax ?? null,
    difficultes: p.niveauDifficulte ? [p.niveauDifficulte] : [],
    langues: langues(p),
    etapes: [...new Map([...(p.etapes ?? [])].sort((a, b) => b.numeroJour - a.numeroJour || b.ordre - a.ordre)
      .map((e) => [e.numeroJour, { jour: e.numeroJour, lieu: e.lieu }])).values()].reverse(),
  };
}

export function carteOffre(o: OffreProduit, tous: Produit[]): Carte {
  const inclus = tous.filter((p) => o.produitIds.includes(p.idProduit) && produitVisible(p));
  const capacites = inclus.map((p) => p.capaciteMax).filter((c): c is number => c != null);
  return {
    type: 'OFFRE', id: o.idOffre, titre: o.titre,
    lieu: [...new Set(inclus.map((p) => p.destination))].join(' · '),
    info: `${inclus.length} produit${inclus.length > 1 ? 's' : ''}`, description: o.description,
    image: inclus.find((p) => p.imagePrincipale)?.imagePrincipale,
    prix: o.prixGlobal ?? null, lien: ['/catalogue/offres', o.idOffre], creeLe: o.createdAt,
    recherche: normaliser([o.titre, o.description, ...inclus.map((p) => `${p.titre} ${p.destination}`)].join(' ')),
    themes: normaliser([o.titre, ...inclus.map((p) => `${p.titre} ${p.sousCategorie}`)].join(' ')),
    capacite: capacites.length ? Math.min(...capacites) : null,
    difficultes: inclus.map((p) => p.niveauDifficulte ?? '').filter(Boolean),
    langues: [...new Set(inclus.flatMap(langues))],
    dateDebut: o.dateDebut, dateFin: o.dateFin,
  };
}

export const cartesPubliques = (produits: Produit[], offres: OffreProduit[]): Carte[] => [
  ...produits.filter(produitVisible).map(carteProduit),
  ...offres.filter(offreVisible).map((o) => carteOffre(o, produits)),
];

export const typeLabel = (t: TypeCarte) => ({ ACTIVITE: 'Activité', CIRCUIT: 'Circuit', OFFRE: 'Offre' })[t];

/** Préfixe des liens du catalogue : '/touriste' dans l'espace touriste, '' côté visiteur. */
export const espace = (url: string) => (url.startsWith('/touriste') ? '/touriste' : '');
