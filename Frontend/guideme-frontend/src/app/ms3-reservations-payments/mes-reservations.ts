import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import QRCode from 'qrcode';
import { Session } from '../ms1-users/session';
import { ReservationResponse, ReservationsApi } from './reservations-api';
import { ouvrirRecuImprimable } from './recu-imprimable';

@Component({
  selector: 'app-mes-reservations',
  imports: [RouterLink, DatePipe, DecimalPipe, FormsModule],
  templateUrl: './mes-reservations.html',
  styleUrl: './mes-reservations.scss',
})
export class MesReservations {
  private readonly api = inject(ReservationsApi);
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  readonly utilisateur = computed(() => this.session.connecte());
  readonly reservations = signal<ReservationResponse[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal('');
  readonly actionMessage = signal('');
  readonly actionEnCours = signal<number | null>(null);
  readonly detailsOuverts = signal<number | null>(null);
  readonly annulationDemandee = signal<ReservationResponse | null>(null);
  readonly motifAnnulation = signal('');
  readonly qrCodes = signal<Record<number, string>>({});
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
      next: (liste) => {
        const triees = [...liste].sort((a, b) => b.dateReservation.localeCompare(a.dateReservation));
        this.reservations.set(triees);
        void this.genererBillets(triees);
      },
      error: (e) => this.erreur.set(e.status === 0 || e.status === 502 || e.status === 503
        ? 'Le service des réservations est indisponible. Vérifie que la Gateway et MS3 sont démarrés.'
        : 'Impossible de charger tes réservations pour le moment.'),
    });
  }

  libelleType(r: ReservationResponse) { return r.typeReservation === 'OFFRE' ? 'Offre touristique' : 'Activité ou circuit'; }

  libelleMode(mode: ReservationResponse['modePaiement']) {
    return mode === 'CARTE_BANCAIRE' ? 'Carte bancaire' : mode === 'PAYPAL' ? 'PayPal' : mode === 'ESPECES' ? 'Espèces' : 'Non réglé';
  }

  timeline(r: ReservationResponse) {
    if (r.statut === 'ANNULEE') return ['Créée', 'Annulée'];
    if (r.statut === 'EXPIREE') return ['Créée', 'Expirée'];
    if (r.statut === 'CONFIRMEE') return ['Créée', 'Confirmée'];
    return ['Créée', 'En attente de paiement'];
  }

  estTerminee(r: ReservationResponse) {
    return r.statut === 'CONFIRMEE' && !!r.dateExperience && new Date(r.dateExperience).getTime() < Date.now();
  }

  peutAnnuler(r: ReservationResponse) {
    if (r.statut !== 'CONFIRMEE' && r.statut !== 'EN_ATTENTE_PAIEMENT') return false;
    return !r.dateExperience || Date.now() < Date.parse(r.dateExperience);
  }

  peutRembourser(r: ReservationResponse) {
    return r.statutPaiement === 'VALIDE' && !!r.dateExperience
      && Date.now() < Date.parse(r.dateExperience) - 48 * 60 * 60 * 1000;
  }

  peutPayer(r: ReservationResponse) {
    return r.statut === 'EN_ATTENTE_PAIEMENT' && (!r.dateExpiration || Date.now() < Date.parse(r.dateExpiration));
  }

  tempsRestant(r: ReservationResponse) {
    if (!r.dateExpiration) return '';
    const secondes = Math.max(0, Math.floor((Date.parse(r.dateExpiration) - Date.now()) / 1000));
    return `${String(Math.floor(secondes / 60)).padStart(2, '0')}:${String(secondes % 60).padStart(2, '0')}`;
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
          ? 'Cette expérience est déjà passée et ne peut plus être annulée.'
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
    void this.router.navigate(['/touriste/paiement', r.idReservation]);
  }

  private async genererBillets(reservations: ReservationResponse[]) {
    const qrs = { ...this.qrCodes() };
    for (const reservation of reservations) {
      if (reservation.statut === 'CONFIRMEE' && !qrs[reservation.idReservation]) {
        try { qrs[reservation.idReservation] = await QRCode.toDataURL(`GUIDINI:${reservation.numeroReservation}`, { width: 144, margin: 1 }); }
        catch { /* Le reçu reste consultable même si la génération locale du QR échoue. */ }
      }
    }
    this.qrCodes.set(qrs);
  }

  imprimerRecu(r: ReservationResponse) {
    const statut = r.statutPaiement || 'EN_ATTENTE';
    const ouvert = ouvrirRecuImprimable({
      reference: r.numeroReservation,
      experience: this.libelleType(r),
      voyageur: r.participants[0] || 'Voyageur Guidini',
      dateExperience: r.dateExperience
        ? new Date(r.dateExperience).toLocaleDateString('fr-TN', { dateStyle: 'long' })
        : 'À confirmer avec le prestataire',
      nombreVoyageurs: r.nombrePlaces,
      montant: r.montantTotal,
      modePaiement: this.libelleMode(r.modePaiement),
      statutPaiement: statut,
    });
    if (!ouvert) this.actionMessage.set('Autorise les fenêtres pop-up pour ouvrir le reçu.');
  }
}
