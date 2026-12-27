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
  nombreAdultes?: number;
  nombreEnfants?: number;
  participants: string[];
  dateExperience: string | null;
}

export interface ReservationResponse extends ReservationRequest {
  idReservation: number;
  numeroReservation: string;
  dateExpiration: string | null;
  montantTotal: number;
  dateReservation: string;
  dateExperience: string | null;
  dateAnnulation: string | null;
  motifAnnulation: string | null;
  modePaiement: ModePaiement | null;
  statut: 'EN_ATTENTE_PAIEMENT' | 'CONFIRMEE' | 'ANNULEE' | 'EXPIREE';
  statutPaiement: 'EN_ATTENTE' | 'VALIDE' | 'ECHOUE' | 'REMBOURSE' | null;
}

export interface PaiementResponse {
  idPaiement: number;
  idReservation: number;
  montant: number;
  marqueCarte?: string | null;
  quatreDerniersChiffres?: string | null;
  mode: ModePaiement;
  datePaiement: string;
  statut: 'EN_ATTENTE' | 'VALIDE' | 'ECHOUE';
}

export interface DisponibiliteResponse {
  typeReservation: TypeReservation;
  idActivite: number | null;
  idOffre: number | null;
  prixUnitaire: number;
  prixEnfant: number | null;
  datePrevue: string | null;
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

  listerPourClient(idClient: number): Observable<ReservationResponse[]> {
    return this.http.get<ReservationResponse[]>(`${API_URL}/reservations/client/${idClient}`);
  }

  listerPourPrestataire(): Observable<ReservationResponse[]> {
    return this.http.get<ReservationResponse[]>(`${API_URL}/reservations/prestataire`);
  }

  reservation(idReservation: number): Observable<ReservationResponse> {
    return this.http.get<ReservationResponse>(`${API_URL}/reservations/${idReservation}`);
  }

  getReservation(idReservation: number): Observable<ReservationResponse> {
    return this.reservation(idReservation);
  }

  payer(idReservation: number, mode: ModePaiement, simulationEchec = false,
        carte?: {
          numeroCarte: string;
          titulaireCarte: string;
          expirationCarte: string;
          cryptogramme: string;
          codeSecure: string;
          otpEssais: number;
        }): Observable<PaiementResponse> {
    return this.http.post<PaiementResponse>(`${API_URL}/paiements`, {
      idReservation, mode, simulationEchec,
      numeroCarte: carte?.numeroCarte, titulaireCarte: carte?.titulaireCarte,
      expirationCarte: carte?.expirationCarte, cryptogramme: carte?.cryptogramme,
      codeSecure: carte?.codeSecure, otpEssais: carte?.otpEssais,
    }, { headers: { 'Idempotency-Key': crypto.randomUUID() } });
  }

  annuler(idReservation: number, motif?: string): Observable<ReservationResponse> {
    return this.http.patch<ReservationResponse>(`${API_URL}/reservations/${idReservation}/cancel`, { motif: motif ?? null });
  }
}
