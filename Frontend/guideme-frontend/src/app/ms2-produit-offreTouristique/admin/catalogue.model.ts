/** Types alignés sur les entités du microservice MS2 (com.guidini.ms2.domain). */

export type CategorieProduit = 'ACTIVITE' | 'CIRCUIT';
export type StatutPublication = 'BROUILLON' | 'EN_ATTENTE' | 'PUBLIEE' | 'REFUSEE' | 'ARCHIVEE';

/** Nature d'un moment du programme (icônes et libellés : programme/programme.ts). */
export type TypeEtape = 'TRANSFERT' | 'VISITE' | 'ACTIVITE' | 'REPAS' | 'PAUSE' | 'NUIT';

/** Arrêt où le prestataire passe chercher des clients, dans l'ordre de passage. */
export interface ArretDepart {
  nom: string;
  /** Zone dessinée autour de l'arrêt. MS2 la garde dans `zone`, avec le rang de l'arrêt pour numéro. */
  coins?: [number, number][];
  heure?: string | null; // "HH:mm"
  latitude?: number | null;
  longitude?: number | null;
}

/** Coin d'une zone ; `numero` regroupe les coins d'une même zone. */
export interface PointZone { latitude: number; longitude: number; numero?: number | null; exclusion?: boolean | null; }

export interface EtapeCircuit {
  idEtape?: number;
  numeroJour: number;
  ordre: number;
  lieu: string;
  titre?: string; // sans titre, le lieu sert de titre
  type?: TypeEtape;
  dureeMinutes?: number | null;
  tempsFort?: boolean;
  optionnelle?: boolean;
  imageUrl?: string;
  latitude?: number | null;
  longitude?: number | null;
  heureDebut?: string; // "HH:mm"
  heureFin?: string;
  distanceKm?: number | null;
  description?: string;
}

export interface Produit {
  idProduit: number;
  titre: string;
  description: string;
  categorie: CategorieProduit;
  sousCategorie?: string;
  destination: string;
  adresse?: string;
  pointRendezVous?: string;
  latitude?: number | null; // point exact d’une activité
  longitude?: number | null;
  lieuDepart?: string;
  lieuArrivee?: string;
  dureeMinutes?: number | null;
  dureeJours?: number | null;
  datePrevue?: string | null; // "yyyy-MM-dd"
  distanceKm?: number | null;
  transport?: string;
  niveauDifficulte?: string;
  prixAdulte?: number | null;
  prixEnfant?: number | null;
  capaciteMin?: number | null;
  capaciteMax?: number | null;
  ageMinimum?: number | null;
  langues?: string; // séparées par des virgules, comme en base
  accessiblePMR?: boolean;
  inclus?: string;
  nonInclus?: string;
  conditions?: string;
  equipement?: string;
  imagePrincipale?: string;
  statut: StatutPublication;
  proprietaireId?: number;
  prestataire?: string; // libellé d'affichage (fourni par MS1 plus tard)
  motifRefus?: string;
  createdAt: string;
  updatedAt: string;
  etapes: EtapeCircuit[];
  /** false : programme caché aux touristes. */
  afficherItineraire?: boolean;
  titresJours: string[];
  // Départ : l'adresse est `pointRendezVous`, son point `latitude` / `longitude`.
  typeDepart?: 'RENDEZ_VOUS' | 'PRISE_EN_CHARGE';
  heureDepart?: string | null; // "HH:mm"
  minutesAvance?: number | null;
  descriptionDepart?: string;
  photoDepart?: string;
  modePriseEnCharge?: 'ARRETS' | 'ZONE';
  confirmationDepart?: 'LA_VEILLE' | 'A_LA_RESERVATION';
  arrets: ArretDepart[];
  zone: PointZone[];
}

export interface OffreProduit {
  idOffre: number;
  titre: string;
  description: string;
  prixGlobal?: number | null;
  dateDebut?: string; // "yyyy-MM-dd"
  dateFin?: string;
  inclus?: string;
  nonInclus?: string;
  conditions?: string;
  statut: StatutPublication;
  prestataire?: string;
  motifRefus?: string;
  createdAt: string;
  updatedAt: string;
  produitIds: number[];
}

export const STATUTS: { value: StatutPublication; label: string }[] = [
  { value: 'BROUILLON', label: 'Brouillon' },
  { value: 'EN_ATTENTE', label: 'En attente' },
  { value: 'PUBLIEE', label: 'Publiée' },
  { value: 'REFUSEE', label: 'Refusée' },
  { value: 'ARCHIVEE', label: 'Archivée' },
];

export const statutLabel = (s: StatutPublication) => STATUTS.find((x) => x.value === s)?.label ?? s;

export const LANGUES = ['Français', 'Anglais', 'Arabe', 'Allemand', 'Italien'];
export const DIFFICULTES = ['Facile', 'Moyen', 'Difficile'];

export function dureeLabel(p: Pick<Produit, 'categorie' | 'dureeMinutes' | 'dureeJours'>): string {
  if (p.categorie === 'CIRCUIT') return p.dureeJours ? `${p.dureeJours} jour${p.dureeJours > 1 ? 's' : ''}` : '—';
  const m = p.dureeMinutes;
  if (!m) return '—';
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return r ? `${h} h ${String(r).padStart(2, '0')}` : `${h} heure${h > 1 ? 's' : ''}`;
}
