import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PaiementResponse, ReservationsApi, TypeReservation } from './reservations-api';
import { ReservationResponse } from './reservations-api';

@Component({
  selector: 'app-reservation-test',
  imports: [FormsModule],
  templateUrl: './reservation-test.html',
  styleUrl: './reservation-test.scss',
})
export class ReservationTest {
  private readonly api = inject(ReservationsApi);

  idClient = 1;
  typeReservation: TypeReservation = 'ACTIVITE';
  idActivite: number | null = 1;
  idOffre: number | null = null;
  nombrePlaces = 1;
  participants = 'Participant 1';
  mode: 'CARTE_BANCAIRE' | 'ESPECES' = 'CARTE_BANCAIRE';
  idReservationRecherche: number | null = 1;

  readonly reservation = signal<ReservationResponse | null>(null);
  readonly paiement = signal<PaiementResponse | null>(null);
  readonly chargementReservation = signal(false);
  readonly chargementRecherche = signal(false);
  readonly chargementPaiement = signal(false);
  readonly erreur = signal('');
  readonly etape = signal(1);

  changerType(type: TypeReservation) {
    this.typeReservation = type;
    this.idActivite = type === 'ACTIVITE' ? 1 : null;
    this.idOffre = type === 'OFFRE' ? 1 : null;
  }

  chargerReservation() {
    if (!this.idReservationRecherche) return;
    this.erreur.set('');
    this.chargementRecherche.set(true);
    this.api.getReservation(this.idReservationRecherche).subscribe({
      next: (reservation) => {
        this.reservation.set(reservation);
        this.etape.set(reservation.statut === 'EN_ATTENTE_PAIEMENT' ? 2 : 3);
        this.paiement.set(null);
        this.chargementRecherche.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.erreur.set(this.messageErreur(error));
        this.chargementRecherche.set(false);
      },
    });
  }

  creerReservation() {
    this.erreur.set('');
    this.paiement.set(null);
    const noms = this.participants.split(/[\n,]/).map((nom) => nom.trim()).filter(Boolean);

    if (noms.length !== this.nombrePlaces) {
      this.erreur.set(`Indique exactement ${this.nombrePlaces} participant(s).`);
      return;
    }

    this.chargementReservation.set(true);
    this.api.creerReservation({
      idClient: this.idClient,
      typeReservation: this.typeReservation,
      idActivite: this.typeReservation === 'ACTIVITE' ? this.idActivite : null,
      idOffre: this.typeReservation === 'OFFRE' ? this.idOffre : null,
      nombrePlaces: this.nombrePlaces,
      participants: noms,
      dateExperience: this.dateFuture(),
    }).subscribe({
      next: (reservation) => {
        this.reservation.set(reservation);
        this.etape.set(2);
        this.chargementReservation.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.erreur.set(this.messageErreur(error));
        this.chargementReservation.set(false);
      },
    });
  }

  payer() {
    const reservationId = this.reservation()?.idReservation;
    if (!reservationId) return;
    this.erreur.set('');
    this.chargementPaiement.set(true);
    this.api.payer(reservationId, this.mode).subscribe({
      next: (paiement) => {
        this.paiement.set(paiement);
        this.api.getReservation(reservationId).subscribe({
          next: (reservation) => {
            this.reservation.set(reservation);
            this.etape.set(3);
            this.chargementPaiement.set(false);
          },
          error: () => {
            this.chargementPaiement.set(false);
          },
        });
      },
      error: (error: HttpErrorResponse) => {
        this.erreur.set(this.messageErreur(error));
        this.chargementPaiement.set(false);
      },
    });
  }

  nouvelleReservation() {
    this.reservation.set(null);
    this.paiement.set(null);
    this.etape.set(1);
    this.erreur.set('');
  }

  montantApercu(): number {
    return Math.max(0, Number(this.nombrePlaces) || 0) * 50;
  }

  participantsSaisis(): string[] {
    return this.participants.split(/[\n,]/).map((nom) => nom.trim()).filter(Boolean);
  }

  private messageErreur(error: HttpErrorResponse): string {
    return error.error?.message ?? `Erreur HTTP ${error.status || ''} : vérifie que MS3 est démarré.`;
  }

  private dateFuture(): string {
    const date = new Date();
    date.setDate(date.getDate() + 7);
    return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 19);
  }
}
