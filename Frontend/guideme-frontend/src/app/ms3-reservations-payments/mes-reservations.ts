import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { Session } from '../ms1-users/session';
import { ReservationResponse, ReservationsApi } from './reservations-api';

@Component({
  selector: 'app-mes-reservations',
  imports: [RouterLink, DatePipe, DecimalPipe, FormsModule],
  templateUrl: './mes-reservations.html',
  styleUrl: './mes-reservations.scss',
})
export class MesReservations {
  private readonly api = inject(ReservationsApi);
  private readonly session = inject(Session);
  readonly utilisateur = computed(() => this.session.connecte());
  readonly reservations = signal<ReservationResponse[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal('');
  readonly actionMessage = signal('');
  readonly actionEnCours = signal<number | null>(null);
  readonly detailsOuverts = signal<number | null>(null);
  readonly impressionId = signal<number | null>(null);
  readonly annulationDemandee = signal<ReservationResponse | null>(null);
  readonly motifAnnulation = signal('');
  readonly resultatAnnulation = signal<{ titre: string; message: string; remboursement: boolean } | null>(null);
  private minuterieResultat?: number;

  constructor() { this.charger(); }

  charger() {
    const compte = this.utilisateur();
    if (!compte || compte.role !== 'TOURISTE') {
      this.chargement.set(false);
      this.erreur.set('Connecte-toi avec ton compte touriste pour consulter tes réservations.');
      return;
    }
    this.chargement.set(true);
    this.erreur.set('');
    this.api.listerPourClient(compte.id).pipe(finalize(() => this.chargement.set(false))).subscribe({
      next: (liste) => this.reservations.set([...liste].sort((a, b) => b.dateReservation.localeCompare(a.dateReservation))),
      error: (e) => this.erreur.set(e.status === 0 || e.status === 502 || e.status === 503
        ? 'Le service des réservations est indisponible. Vérifie que la Gateway et MS3 sont démarrés.'
        : 'Impossible de charger tes réservations pour le moment.'),
    });
  }

  libelleType(r: ReservationResponse) { return r.typeReservation === 'OFFRE' ? 'Offre touristique' : 'Activité ou circuit'; }

  estTerminee(r: ReservationResponse) {
    return r.statut === 'CONFIRMEE' && !!r.dateExperience && new Date(r.dateExperience).getTime() < Date.now();
  }

  peutAnnuler(r: ReservationResponse) {
    if (r.statut !== 'CONFIRMEE' && r.statut !== 'EN_ATTENTE_PAIEMENT') return false;
    const dateReservation = Date.parse(r.dateReservation);
    return Number.isFinite(dateReservation) && Date.now() <= dateReservation + 10 * 60 * 60 * 1000;
  }

  libelleStatut(r: ReservationResponse) {
    if (this.estTerminee(r)) return 'Terminée';
    return ({ CONFIRMEE: 'Confirmée', EN_ATTENTE_PAIEMENT: 'En attente de paiement', ANNULEE: 'Annulée', EXPIREE: 'Expirée' })[r.statut];
  }

  basculerDetails(id: number) { this.detailsOuverts.update((actuel) => actuel === id ? null : id); }

  annuler(r: ReservationResponse) {
    this.annulationDemandee.set(r);
    this.motifAnnulation.set('');
    this.actionMessage.set('');
  }

  fermerConfirmationAnnulation() {
    if (this.actionEnCours() === this.annulationDemandee()?.idReservation) return;
    this.annulationDemandee.set(null);
  }

  confirmerAnnulation() {
    const reservation = this.annulationDemandee();
    if (!reservation) return;
    this.actionEnCours.set(reservation.idReservation);
    this.actionMessage.set('');
    this.api.annuler(reservation.idReservation, this.motifAnnulation().trim() || undefined)
      .pipe(finalize(() => this.actionEnCours.set(null)))
      .subscribe({
        next: (maj) => {
          this.reservations.update((liste) => liste.map((item) => item.idReservation === maj.idReservation ? maj : item));
          this.annulationDemandee.set(null);
          const remboursement = maj.statutPaiement === 'REMBOURSE';
          this.afficherResultatAnnulation(remboursement, reservation.montantTotal);
        },
        error: (e: { error?: { message?: string; detail?: string }; status?: number }) => {
          this.annulationDemandee.set(null);
          this.actionMessage.set(e.error?.message || e.error?.detail || (e.status === 400
            ? 'Le délai de 10 heures après la réservation est dépassé.'
            : e.status === 404
              ? 'MS3 semble encore lancé avec une ancienne version. Redémarre MS3 pour activer cette route d’annulation.'
            : e.status === 403
              ? 'Seul le compte associé à cette réservation peut l’annuler.'
              : e.status === 409
                ? 'Cette réservation est déjà annulée ou expirée.'
                : 'Le service n’a pas pu annuler cette réservation. Réessaie dans quelques instants.'));
        },
      });
  }

  private afficherResultatAnnulation(remboursement: boolean, montant: number) {
    if (this.minuterieResultat !== undefined) window.clearTimeout(this.minuterieResultat);
    this.resultatAnnulation.set(remboursement
      ? {
          titre: 'Réservation annulée',
          message: `Le remboursement de ${montant.toLocaleString('fr-TN')} TND est enregistré en mode démonstration. Aucun transfert bancaire réel n’est déclenché ; en production, l’affichage peut prendre jusqu’à 24 h selon la banque.`,
          remboursement: true,
        }
      : {
          titre: 'Réservation annulée',
          message: 'Votre réservation est annulée. Aucun remboursement n’est à effectuer, car aucun paiement validé n’est associé.',
          remboursement: false,
        });
    this.minuterieResultat = window.setTimeout(() => this.resultatAnnulation.set(null), 9000);
  }

  fermerResultatAnnulation() {
    if (this.minuterieResultat !== undefined) window.clearTimeout(this.minuterieResultat);
    this.resultatAnnulation.set(null);
  }

  finaliserPaiement(r: ReservationResponse) {
    this.actionEnCours.set(r.idReservation);
    this.actionMessage.set('');
    this.api.payer(r.idReservation, 'CARTE_BANCAIRE')
      .pipe(finalize(() => this.actionEnCours.set(null)))
      .subscribe({
        next: (paiement) => this.reservations.update((liste) => liste.map((item) => item.idReservation === r.idReservation
          ? { ...item, statut: paiement.statut === 'VALIDE' ? 'CONFIRMEE' : item.statut, statutPaiement: paiement.statut }
          : item)),
        error: (e) => this.actionMessage.set(e.error?.message || 'Le paiement n’a pas abouti. Tu peux réessayer.'),
      });
  }

  imprimerRecu(r: ReservationResponse) {
    this.detailsOuverts.set(r.idReservation);
    this.impressionId.set(r.idReservation);
    window.setTimeout(() => window.print(), 50);
  }
}
