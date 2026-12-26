import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize, switchMap } from 'rxjs';
import { Session } from '../ms1-users/session';
import { ModePaiement, ReservationsApi, TypeReservation } from './reservations-api';

export interface ArticleReservation {
  id: number;
  type: TypeReservation;
  titre: string;
  lieu?: string;
  image?: string;
  prixIndicatif?: number | null;
}

type Etape = 'formulaire' | 'confirmation';

@Component({
  selector: 'app-reservation-dialog',
  imports: [FormsModule, RouterLink, DecimalPipe],
  templateUrl: './reservation-dialog.html',
  styleUrl: './reservation-dialog.scss',
})
export class ReservationDialog {
  readonly article = input.required<ArticleReservation>();
  private readonly api = inject(ReservationsApi);
  private readonly session = inject(Session);

  readonly ouverte = signal(false);
  readonly etape = signal<Etape>('formulaire');
  readonly chargement = signal(false);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly disponibilite = signal<{ prixUnitaire: number; placesDisponibles: number; capaciteTotale: number } | null>(null);
  readonly nombre = signal(1);
  readonly participants = signal(['']);
  readonly mode = signal<ModePaiement>('CARTE_BANCAIRE');
  readonly dateExperience = signal(this.dateDefaut());
  carte = { titulaire: '', numero: '', expiration: '', cryptogramme: '' };
  readonly idReservation = signal<number | null>(null);
  readonly idPaiement = signal<number | null>(null);
  readonly total = computed(() => (this.disponibilite()?.prixUnitaire ?? this.article().prixIndicatif ?? 0) * this.nombre());
  readonly touriste = computed(() => this.session.connecte()?.role === 'TOURISTE' ? this.session.connecte() : null);
  /** Après la connexion : la réservation de l'activité, ou la fiche de l'offre. */
  readonly retour = computed(() => this.article().type === 'ACTIVITE'
    ? `/touriste/reservation/${this.article().id}` : `/touriste/catalogue/offres/${this.article().id}`);

  ouvrir() {
    this.ouverte.set(true);
    this.etape.set('formulaire');
    this.erreur.set('');
    this.idReservation.set(null);
    this.idPaiement.set(null);
    this.nombre.set(1);
    this.participants.set([this.nomUtilisateur()]);
    this.mode.set('CARTE_BANCAIRE');
    this.dateExperience.set(this.dateDefaut());
    this.carte = { titulaire: this.nomUtilisateur(), numero: '', expiration: '', cryptogramme: '' };
    this.disponibilite.set(null);
    if (!this.touriste()) return;
    this.chargement.set(true);
    this.api.disponibilite(this.article().type, this.article().id)
      .pipe(finalize(() => this.chargement.set(false)))
      .subscribe({
        next: (value) => {
          this.disponibilite.set({ prixUnitaire: Number(value.prixUnitaire), placesDisponibles: value.placesDisponibles, capaciteTotale: value.capaciteTotale });
          this.mettreAJourNombre(1);
        },
        error: (e: unknown) => this.erreur.set(this.messageErreur(e, 'Impossible de vérifier les places. Vérifie que MS3 et l’API Gateway sont démarrés.')),
      });
  }

  fermer() { if (!this.envoi()) this.ouverte.set(false); }

  mettreAJourNombre(value: number) {
    const limite = this.disponibilite()?.placesDisponibles ?? 20;
    const n = Math.max(1, Math.min(Number(value) || 1, Math.max(limite, 1), 20));
    this.nombre.set(n);
    const noms = [...this.participants()];
    while (noms.length < n) noms.push('');
    this.participants.set(noms.slice(0, n));
  }

  setParticipant(index: number, nom: string) {
    const noms = [...this.participants()];
    noms[index] = nom;
    this.participants.set(noms);
  }

  payer() {
    const client = this.touriste();
    if (!client) { this.erreur.set('Connecte-toi avec un compte touriste pour continuer.'); return; }
    if (!this.disponibilite()) { this.erreur.set('La disponibilité n’a pas encore été vérifiée.'); return; }
    const paiementAccepte = this.paiementDemoValide();
    const noms = this.participants().map((n) => n.trim());
    if (noms.length !== this.nombre() || noms.some((n) => !n)) { this.erreur.set('Indique le nom de chaque participant.'); return; }
    this.envoi.set(true);
    this.erreur.set('');
    this.api.creerReservation({
      idClient: client.id,
      typeReservation: this.article().type,
      idActivite: this.article().type === 'ACTIVITE' ? this.article().id : null,
      idOffre: this.article().type === 'OFFRE' ? this.article().id : null,
      nombrePlaces: this.nombre(),
      participants: noms,
      dateExperience: this.dateExperience(),
    }).pipe(
      switchMap((reservation) => {
        this.idReservation.set(reservation.idReservation);
        return this.api.payer(reservation.idReservation, this.mode(), !paiementAccepte);
      }),
      finalize(() => this.envoi.set(false)),
    ).subscribe({
      next: (paiement) => {
        this.idPaiement.set(paiement.idPaiement);
        if (paiement.statut === 'VALIDE' || this.mode() === 'ESPECES') this.etape.set('confirmation');
        else this.erreur.set('Paiement refusé. Ta réservation reste en attente : vérifie ta carte et réessaie.');
      },
      error: (e: unknown) => {
        const id = this.idReservation();
        this.erreur.set(this.messageErreur(e, id ? 'Le paiement n’a pas abouti. Ta réservation reste en attente de paiement.' : 'La réservation n’a pas pu être créée.'));
      },
    });
  }

  retenterPaiement() {
    const id = this.idReservation();
    if (id == null) return;
    const paiementAccepte = this.paiementDemoValide();
    this.envoi.set(true);
    this.erreur.set('');
    this.api.payer(id, this.mode(), !paiementAccepte).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: (paiement) => {
        this.idPaiement.set(paiement.idPaiement);
        if (paiement.statut === 'VALIDE' || this.mode() === 'ESPECES') this.etape.set('confirmation');
        else this.erreur.set('Paiement refusé. Ta réservation reste en attente : vérifie ta carte et réessaie.');
      },
      error: (e: unknown) => this.erreur.set(this.messageErreur(e, 'Le paiement n’a pas abouti. Réessaie.')),
    });
  }

  private paiementDemoValide() {
    if (this.mode() !== 'CARTE_BANCAIRE') return true;
    const numero = this.carte.numero.replace(/\s/g, '');
    if (!this.carte.titulaire.trim() || numero !== '4242424242424242'
      || !/^\d{2}\/\d{2}$/.test(this.carte.expiration) || !/^\d{3,4}$/.test(this.carte.cryptogramme)) {
      this.erreur.set('Simulation uniquement : utilise 4242 4242 4242 4242 et complète les autres champs.');
      return false;
    }
    return true;
  }

  formaterExpiration(value: string) {
    const chiffres = value.replace(/\D/g, '').slice(0, 4);
    this.carte.expiration = chiffres.length > 2 ? `${chiffres.slice(0, 2)}/${chiffres.slice(2)}` : chiffres;
  }

  private nomUtilisateur() {
    const u = this.touriste();
    return [u?.prenom, u?.nom].filter(Boolean).join(' ');
  }

  private dateDefaut() {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    d.setMinutes(0, 0, 0);
    return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
  }

  private messageErreur(error: unknown, fallback: string) {
    if (error instanceof HttpErrorResponse) {
      const message = error.error?.message ?? error.error?.detail;
      if (typeof message === 'string' && message.trim()) return message;
      if (error.status === 0 || error.status === 502 || error.status === 503) return 'Service momentanément indisponible. Vérifie que l’API Gateway, MS3 et MS2 sont démarrés.';
      if (error.status === 409) return 'Il ne reste pas assez de places pour le nombre de voyageurs choisi.';
      if (error.status === 500) return 'Le serveur renvoie une erreur interne (HTTP 500) pendant la vérification des places. La cause exacte est dans le terminal IntelliJ de MS3.';
    }
    return fallback;
  }
}
