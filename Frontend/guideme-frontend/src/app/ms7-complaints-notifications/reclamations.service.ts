import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

/** Les routes MS7 passent par l'API Gateway ; le jeton est ajouté par l'intercepteur d'authentification. */
const API = 'http://localhost:8080/api/reclamations';

export const CATEGORIES = [
  { code: 'RESERVATION', libelle: 'Réservation', image: '/touriste/trip.jpg' },
  { code: 'PAIEMENT', libelle: 'Paiement', image: '/touriste/gift.jpg' },
  { code: 'PRODUIT', libelle: 'Activité touristique', image: '/touriste/sahara.jpg' },
  { code: 'OFFRE', libelle: 'Offre', image: '/touriste/offers.jpg' },
  { code: 'COMPTE', libelle: 'Mon compte', image: '/touriste/sidi.jpg' },
  { code: 'AUTRE', libelle: 'Autre', image: '/touriste/carthage.jpg' },
];

export const PRIORITES: Record<string, string> = { BASSE: 'Basse', NORMALE: 'Normale', HAUTE: 'Haute' };

export type Statut = 'OUVERTE' | 'EN_COURS' | 'RESOLUE' | 'REJETEE' | 'ANNULEE';

export const STATUTS: Record<Statut, string> = {
  OUVERTE: 'En attente', EN_COURS: 'En cours', RESOLUE: 'Résolue', REJETEE: 'Rejetée', ANNULEE: 'Annulée',
};

export const TYPES_PIECE = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const TAILLE_MAX_PIECE = 5 * 1024 * 1024;
export const MAX_PIECES = 3;

export type ActionAdmin = 'traiter' | 'repondre' | 'resoudre' | 'rejeter';

export interface Piece { id: number; nom: string; type: string; taille: number; }

export interface Demande {
  sujet: string;
  description: string;
  categorie: string;
  priorite: string;
  concerne: string;
}

export interface Reclamation {
  id: number;
  auteurId: number;
  auteurRole: string | null;
  sujet: string;
  description: string;
  categorie: string;
  priorite: string;
  concerne: string | null;
  statut: Statut;
  reponse: string | null;
  creeLe: string;
  historique?: { nouveauStatut: Statut; commentaire: string | null; creeLe: string }[];
  pieces?: Piece[];
}

export interface Conflit { id: number; objet: string; type: string; statut: string; creeLe: string; }

/** Taille d'une page côté MS7. */
export const TAILLE_PAGE = 20;

@Injectable({ providedIn: 'root' })
export class Reclamations {
  private readonly http = inject(HttpClient);

  mesReclamations(page: number) {
    return this.http.get<Reclamation[]>(`${API}/mes-reclamations?page=${page}`);
  }

  /** Administrateur : toutes les réclamations, filtrées par statut. */
  toutes(statut: Statut | '', page: number) {
    return this.http.get<Reclamation[]>(`${API}?page=${page}${statut ? '&statut=' + statut : ''}`);
  }

  traiter(id: number, action: ActionAdmin, reponse: string) {
    return this.http.patch<Reclamation>(`${API}/${id}/${action}`, { reponse });
  }

  /** Noms des auteurs (MS1, réservé à l'administrateur). */
  comptes() {
    return this.http.get<{ id: number; nom?: string; prenom?: string }[]>(API.replace('reclamations', 'utilisateurs'));
  }

  mesConflits() {
    return this.http.get<Conflit[]>(API.replace('reclamations', 'conflits/mes-conflits'));
  }

  detail(id: number) {
    return this.http.get<Reclamation>(`${API}/${id}`);
  }

  deposer(demande: Demande) {
    return this.http.post<Reclamation>(API, demande);
  }

  modifier(id: number, demande: Demande) {
    return this.http.patch<Reclamation>(`${API}/${id}`, demande);
  }

  annuler(id: number) {
    return this.http.patch<Reclamation>(`${API}/${id}/annuler`, {});
  }

  joindre(id: number, fichier: File) {
    return this.http.post<Piece>(`${API}/${id}/pieces?nom=${encodeURIComponent(fichier.name.slice(-150))}`, fichier,
      { headers: new HttpHeaders({ 'Content-Type': fichier.type }) });
  }

  telecharger(id: number, piece: Piece) {
    return this.http.get(`${API}/${id}/pieces/${piece.id}`, { responseType: 'blob' });
  }

  retirerPiece(id: number, pieceId: number) {
    return this.http.delete<void>(`${API}/${id}/pieces/${pieceId}`);
  }
}

export function categorie(code: string) {
  return CATEGORIES.find((c) => c.code === code) ?? CATEGORIES[CATEGORIES.length - 1];
}

export function numero(id: number) {
  return `REC-${String(id).padStart(4, '0')}`;
}

export function tailleLisible(octets: number) {
  return octets < 1024 * 1024 ? `${Math.max(1, Math.round(octets / 1024))} Ko` : `${(octets / 1024 / 1024).toFixed(1)} Mo`;
}

export function messageErreur(e: HttpErrorResponse): string {
  if (e.status === 0 || e.status >= 500) return 'Le service des réclamations est indisponible. Réessayez plus tard.';
  if (e.status === 401) return 'Votre session a expiré. Reconnectez-vous.';
  return e.error?.erreur ?? e.error?.detail ?? `La demande a échoué (${e.status}).`;
}
