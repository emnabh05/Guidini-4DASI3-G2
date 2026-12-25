import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

const API = 'http://localhost:8080/api';

export const TYPES_CONFLIT: Record<string, string> = {
  RESERVATION: 'Réservation', PAIEMENT: 'Paiement', PRESTATION: 'Prestation', ANNULATION: 'Annulation',
  COMPORTEMENT: 'Comportement', AUTRE: 'Autre',
};

export type StatutConflit = 'OUVERT' | 'EN_MEDIATION' | 'RESOLU' | 'REJETE' | 'RETIRE';

export const STATUTS_CONFLIT: Record<StatutConflit, string> = {
  OUVERT: 'Ouvert', EN_MEDIATION: 'En médiation', RESOLU: 'Résolu', REJETE: 'Rejeté', RETIRE: 'Retiré',
};

export interface Conflit {
  id: number;
  plaignantId: number;
  defendeurId: number;
  type: string;
  referenceType: string | null;
  referenceId: number | null;
  objet: string;
  description: string;
  statut: StatutConflit;
  decisionAdmin: string | null;
  creeLe: string;
  messages?: { id: number; auteurId: number; auteurRole: string; contenu: string; creeLe: string }[];
  historique?: { id: number; nouveauStatut: StatutConflit; commentaire: string | null; creeLe: string }[];
}

@Injectable({ providedIn: 'root' })
export class Conflits {
  private readonly http = inject(HttpClient);

  mesConflits(page: number) {
    return this.http.get<Conflit[]>(`${API}/conflits/mes-conflits?page=${page}`);
  }

  /** Administrateur. */
  tous(statut: string, page: number) {
    return this.http.get<Conflit[]>(`${API}/conflits?page=${page}${statut ? '&statut=' + statut : ''}`);
  }

  detail(id: number) {
    return this.http.get<Conflit>(`${API}/conflits/${id}`);
  }

  ouvrir(demande: { defendeurId: number; type: string; referenceType: string; referenceId: number; objet: string; description: string }) {
    return this.http.post<Conflit>(`${API}/conflits`, demande);
  }

  ecrire(id: number, contenu: string) {
    return this.http.post(`${API}/conflits/${id}/messages`, { contenu });
  }

  retirer(id: number) {
    return this.http.patch<Conflit>(`${API}/conflits/${id}/retirer`, {});
  }

  administrer(id: number, demande: { statut: StatutConflit; decisionAdmin?: string }) {
    return this.http.patch<Conflit>(`${API}/conflits/${id}`, demande);
  }

  /** Propriétaire d'une activité ou d'une offre publiée (MS2) : la partie adverse du voyageur. */
  publication(idActivite: number | null, idOffre: number | null) {
    const chemin = idActivite != null ? `produits/${idActivite}` : `offresTouristiques/${idOffre}`;
    return this.http.get<{ titre?: string; nom?: string; proprietaireId?: number }>(`${API}/${chemin}`);
  }

  /** Nom d'un compte (MS1). */
  compte(id: number) {
    return this.http.get<{ nom?: string; prenom?: string }>(`${API}/utilisateurs/${id}`);
  }
}

export function messageErreurConflit(e: HttpErrorResponse): string {
  if (e.status === 0 || e.status >= 500) return e.error?.erreur ?? 'Le service des conflits est indisponible. Réessayez plus tard.';
  if (e.status === 401) return 'Votre session a expiré. Reconnectez-vous.';
  return e.error?.erreur ?? e.error?.detail ?? `La demande a échoué (${e.status}).`;
}
