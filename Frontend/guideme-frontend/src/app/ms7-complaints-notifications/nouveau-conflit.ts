import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Session } from '../ms1-users/session';
import { ReservationResponse, ReservationsApi } from '../ms3-reservations-payments/reservations-api';
import { Conflits, TYPES_CONFLIT, messageErreurConflit } from './conflits.service';

/**
 * Ouvrir un conflit à partir d'une réservation : la partie adverse en est déduite (le prestataire de l'activité
 * pour un voyageur, le client pour un prestataire), personne n'a à saisir un identifiant.
 */
@Component({
  selector: 'app-nouveau-conflit',
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './nouveau-conflit.html',
  styleUrl: './reclamations.scss',
})
export class NouveauConflit {
  private readonly api = inject(Conflits);
  private readonly reservationsApi = inject(ReservationsApi);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  readonly base: string = inject(ActivatedRoute).snapshot.data['base'];
  readonly liste = this.base === '/prestataire' ? '/prestataire/conflits' : '/touriste/reclamations';
  readonly types = Object.entries(TYPES_CONFLIT);
  readonly connecte = computed(() => this.session.utilisateur() !== null);

  readonly reservations = signal<ReservationResponse[] | null>(null);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  idReservation: number | null = null;
  type = 'PRESTATION';
  objet = '';
  description = '';

  constructor() {
    effect(() => {
      if (this.connecte()) untracked(() => this.charger());
    });
  }

  private charger() {
    const demande = this.base === '/prestataire'
      ? this.reservationsApi.listerPourPrestataire()
      : this.reservationsApi.listerPourClient(this.session.utilisateur()!.id);
    demande.subscribe({
      next: (r) => this.reservations.set(r),
      error: () => this.erreur.set('Impossible de charger vos réservations. Vérifiez que le service des réservations est démarré.'),
    });
  }

  async envoyer(f: NgForm) {
    if (this.envoi()) return;
    const r = this.reservations()?.find((x) => x.idReservation === this.idReservation);
    const objet = this.objet.trim();
    const description = this.description.trim();
    if (!r || objet.length < 3 || description.length < 10) {
      f.control.markAllAsTouched();
      this.erreur.set('Choisissez une réservation, un objet (3 caractères) et une description (10 caractères au minimum).');
      return;
    }
    this.envoi.set(true);
    this.erreur.set('');
    let defendeurId: number | undefined = r.idClient;
    if (this.base !== '/prestataire') {
      try {
        defendeurId = (await firstValueFrom(this.api.publication(r.idActivite ?? null, r.idOffre ?? null))).proprietaireId;
      } catch {
        defendeurId = undefined;
      }
    }
    if (!defendeurId) {
      this.erreur.set('Le prestataire de cette réservation est introuvable. Déposez plutôt une réclamation.');
      this.envoi.set(false);
      return;
    }
    this.api.ouvrir({ defendeurId, type: this.type, referenceType: 'RESERVATION', referenceId: r.idReservation, objet, description })
      .subscribe({
        next: (c) => void this.router.navigate([this.base, 'conflits', c.id]),
        error: (e: HttpErrorResponse) => {
          this.erreur.set(messageErreurConflit(e));
          this.envoi.set(false);
        },
      });
  }
}
