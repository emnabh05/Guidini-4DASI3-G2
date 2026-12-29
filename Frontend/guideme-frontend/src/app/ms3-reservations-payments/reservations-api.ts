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
  dateLimitePaiement?: string | null;
  datePrelevement?: string | null;
}

export interface ReservationResponse extends ReservationRequest {
  idReservation: number;
  numeroReservation: string;
  jetonBillet: string;
  dateExpiration: string | null;
  montantTotal: number;
  dateReservation: string;
  dateExperience: string | null;
  dateAnnulation: string | null;
  motifAnnulation: string | null;
  modePaiement: ModePaiement | null;
  statut: 'EN_ATTENTE_PAIEMENT' | 'CONFIRMEE' | 'ANNULEE' | 'EXPIREE';
  statutPaiement: 'EN_ATTENTE' | 'VALIDE' | 'ECHOUE' | 'REMBOURSE' | null;
  arrondiAccepte: boolean;
  montantDon: number;
  associationId: string | null;
  montantRemboursementEnAttente?: number | null;
  dateRemboursementPrevue?: string | null;
  montantSupplementaireEnAttente?: number | null;
}

export interface ReservationModificationResponse {
  reservation: ReservationResponse;
  montantSupplementaire: number;
  montantRemboursement: number;
}

export interface BilletPublicResponse {
  numeroReservation: string;
  typeReservation: TypeReservation;
  idActivite: number | null;
  idOffre: number | null;
  nombrePlaces: number;
  participants: string[];
  montantTotal: number;
  dateExperience: string | null;
  statutPaiement: PaiementResponse['statut'] | null;
  modePaiement: ModePaiement | null;
  montantPaye: number;
  montantRestant: number;
  arrondiAccepte: boolean;
  montantDon: number;
}

export interface PaiementResponse {
  idPaiement: number;
  idReservation: number;
  montant: number;
  marqueCarte?: string | null;
  quatreDerniersChiffres?: string | null;
  mode: ModePaiement;
  datePaiement: string;
  statut: 'EN_ATTENTE' | 'VALIDE' | 'ECHOUE' | 'REMBOURSE';
  arrondiAccepte: boolean;
  montantDon: number;
  associationId: string | null;
  acompte20: boolean;
}

export interface PaiementImpactResponse {
  totalDons: number;
  nombreVoyageursSolidaires: number;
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

  modifierReservation(idReservation: number, modification: {
    participants: string[];
    nombreAdultes: number;
    nombreEnfants: number;
    typeReservation: TypeReservation;
    idActivite: number | null;
    idOffre: number | null;
  }): Observable<ReservationModificationResponse> {
    return this.http.put<ReservationModificationResponse>(`${API_URL}/reservations/${idReservation}/participants`, modification);
  }

  billetPublic(jeton: string): Observable<BilletPublicResponse> {
    return this.http.get<BilletPublicResponse>(`${API_URL}/reservations/billet/${encodeURIComponent(jeton)}`);
  }

  paiementsReservation(idReservation: number): Observable<PaiementResponse[]> {
    return this.http.get<PaiementResponse[]>(`${API_URL}/paiements/reservation/${idReservation}`);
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
        }, arrondiAccepte = false, acompte20 = false, supplementaire = false,
        acceptePrelevement = false): Observable<PaiementResponse> {
    return this.http.post<PaiementResponse>(`${API_URL}/paiements`, {
      idReservation, mode, simulationEchec,
      arrondiAccepte,
      acompte20,
      supplementaire,
      acceptePrelevement,
      numeroCarte: carte?.numeroCarte, titulaireCarte: carte?.titulaireCarte,
      expirationCarte: carte?.expirationCarte, cryptogramme: carte?.cryptogramme,
      codeSecure: carte?.codeSecure, otpEssais: carte?.otpEssais,
    }, { headers: { 'Idempotency-Key': crypto.randomUUID() } });
  }

  impact(): Observable<PaiementImpactResponse> {
    return this.http.get<PaiementImpactResponse>(`${API_URL}/paiements/impact`);
  }

  /** `date` au format AAAA-MM-JJ ; MS3 vérifie qu'elle précède l'échéance. */
  deplacerPrelevement(idReservation: number, date: string): Observable<ReservationResponse> {
    return this.http.patch<ReservationResponse>(`${API_URL}/reservations/${idReservation}/date-prelevement`, { date });
  }

  annuler(idReservation: number, motif?: string): Observable<ReservationResponse> {
    return this.http.patch<ReservationResponse>(`${API_URL}/reservations/${idReservation}/cancel`, { motif: motif ?? null });
  }
}
