import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

const API_URL = 'http://localhost:8083/api';

export type TypeReservation = 'ACTIVITE' | 'OFFRE';
export type ModePaiement = 'CARTE_BANCAIRE' | 'ESPECES';

export interface ReservationRequest {
  idClient: number;
  typeReservation: TypeReservation;
  idActivite: number | null;
  idOffre: number | null;
  nombrePlaces: number;
  participants: string[];
}

export interface ReservationResponse extends ReservationRequest {
  idReservation: number;
  montantTotal: number;
  dateReservation: string;
  statut: 'EN_ATTENTE_PAIEMENT' | 'CONFIRMEE' | 'ANNULEE' | 'EXPIREE';
}

export interface PaiementResponse {
  idPaiement: number;
  idReservation: number;
  montant: number;
  mode: ModePaiement;
  datePaiement: string;
  statut: 'EN_ATTENTE' | 'VALIDE' | 'ECHOUE';
}

@Injectable({ providedIn: 'root' })
export class ReservationsApi {
  private readonly http = inject(HttpClient);

  creerReservation(request: ReservationRequest): Observable<ReservationResponse> {
    return this.http.post<ReservationResponse>(`${API_URL}/reservations`, request);
  }

  payer(idReservation: number, mode: ModePaiement): Observable<PaiementResponse> {
    return this.http.post<PaiementResponse>(`${API_URL}/paiements`, { idReservation, mode });
  }

  getReservation(idReservation: number): Observable<ReservationResponse> {
    return this.http.get<ReservationResponse>(`${API_URL}/reservations/${idReservation}`);
  }
}
