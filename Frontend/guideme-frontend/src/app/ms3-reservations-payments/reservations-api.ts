import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';

// Les routes MS3 passent par l'API Gateway (8080), comme les autres appels du front.
const API_URL = '/api';

export type TypeReservation = 'ACTIVITE' | 'OFFRE';
export type ModePaiement = 'CARTE_BANCAIRE' | 'PAYPAL' | 'ESPECES';

export interface ReservationRequest {
  idClient: number;
  typeReservation: TypeReservation;
  idActivite: number | null;
  idOffre: number | null;
  nombrePlaces: number;
  participants: string[];
  dateExperience: string;
}

export interface ReservationResponse extends ReservationRequest {
  idReservation: number;
  numeroReservation: string;
  montantTotal: number;
  dateReservation: string;
  dateExperience: string;
  dateAnnulation: string | null;
  motifAnnulation: string | null;
  statut: 'EN_ATTENTE_PAIEMENT' | 'CONFIRMEE' | 'ANNULEE' | 'EXPIREE';
  statutPaiement: 'EN_ATTENTE' | 'VALIDE' | 'ECHOUE' | 'REMBOURSE' | null;
}

export interface PaiementResponse {
  idPaiement: number;
  idReservation: number;
  montant: number;
  mode: ModePaiement;
  datePaiement: string;
  statut: 'EN_ATTENTE' | 'VALIDE' | 'ECHOUE';
}

export interface DisponibiliteResponse {
  typeReservation: TypeReservation;
  idActivite: number | null;
  idOffre: number | null;
  prixUnitaire: number;
  capaciteTotale: number;
  placesReservees: number;
  placesDisponibles: number;
}

@Injectable({ providedIn: 'root' })
export class ReservationsApi {
  private readonly http = inject(HttpClient);

  disponibilite(type: TypeReservation, id: number): Observable<DisponibiliteResponse> {
    const idParam = type === 'OFFRE' ? 'idOffre' : 'idActivite';
    const params = new HttpParams().set('typeReservation', type).set(idParam, id);
    return this.http.get<DisponibiliteResponse>(`${API_URL}/reservations/disponibilite`, { params });
  }

  creerReservation(request: ReservationRequest): Observable<ReservationResponse> {
    return this.http.post<ReservationResponse>(`${API_URL}/reservations`, request);
  }

  payer(idReservation: number, mode: ModePaiement, simulationEchec = false): Observable<PaiementResponse> {
    return this.http.post<PaiementResponse>(`${API_URL}/paiements`, { idReservation, mode, simulationEchec });
  }

  listerPourClient(idClient: number): Observable<ReservationResponse[]> {
    return this.http.get<ReservationResponse[]>(`${API_URL}/reservations/client/${idClient}`);
  }

  getReservation(idReservation: number): Observable<ReservationResponse> {
    return this.http.get<ReservationResponse>(`${API_URL}/reservations/${idReservation}`);
  }

  annuler(idReservation: number, motif?: string): Observable<ReservationResponse> {
    return this.http.patch<ReservationResponse>(`${API_URL}/reservations/${idReservation}/cancel`, { motif: motif ?? null });
  }
}
