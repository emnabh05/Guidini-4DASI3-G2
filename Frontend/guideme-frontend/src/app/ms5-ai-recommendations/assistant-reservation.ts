import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { AbstractControl } from '@angular/forms';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Session } from '../ms1-users/session';
import { DisponibiliteResponse, ReservationResponse, ReservationsApi } from '../ms3-reservations-payments/reservations-api';
import { nomComplet, participantsDistincts } from '../ms3-reservations-payments/validators/paiement.validators';

/** Réserver sans quitter la discussion : places, noms, puis confirmation. Le paiement reste sur sa page. */
@Component({
  selector: 'app-assistant-reservation',
  imports: [FormsModule, RouterLink],
  styleUrl: './assistant-carte.scss',
  template: `
    <div class="carte">
      <b>Réserver : {{ titre() }}</b>
      @if (faite(); as r) {
        <p>✅ Réservation {{ r.numeroReservation }} créée ({{ r.montantTotal }} TND). Elle reste à payer.</p>
        <a class="bouton" [routerLink]="['/touriste/paiement', r.idReservation]" (click)="ferme.emit()">Payer maintenant</a>
      } @else if (dispo(); as d) {
        @if (d.placesDisponibles < 1) {
          <p>Plus aucune place disponible.</p>
        } @else {
          <label>Nombre de places ({{ d.placesDisponibles }} disponibles)
            <input type="number" min="1" [max]="maximum()" [ngModel]="noms().length" (ngModelChange)="ajuster($event)" />
          </label>
          @for (nom of noms(); track $index) {
            <label>Voyageur {{ $index + 1 }} (prénom et nom)
              <input [ngModel]="nom" (ngModelChange)="nommer($index, $event)" maxlength="50" autocomplete="off" />
            </label>
          }
          <p>Total : <b>{{ noms().length * d.prixUnitaire }} TND</b></p>
          <button type="button" class="bouton" [disabled]="envoi()" (click)="confirmer(d)">
            {{ envoi() ? 'Envoi…' : 'Confirmer la réservation' }}
          </button>
        }
      } @else if (!erreur()) {
        <p>Vérification des places…</p>
      }
      @if (erreur()) { <p class="erreur" role="alert">{{ erreur() }}</p> }
    </div>
  `,
})
export class AssistantReservation implements OnInit {
  private readonly api = inject(ReservationsApi);
  private readonly session = inject(Session);

  readonly idProduit = input.required<number>();
  readonly titre = input.required<string>();
  readonly places = input(1);
  readonly ferme = output<void>();

  readonly dispo = signal<DisponibiliteResponse | null>(null);
  readonly noms = signal<string[]>([]);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly faite = signal<ReservationResponse | null>(null);
  readonly maximum = computed(() => Math.min(this.dispo()?.placesDisponibles ?? 1, 10));

  ngOnInit() {
    const u = this.session.utilisateur();
    this.noms.set([[u?.prenom, u?.nom].filter(Boolean).join(' ')]);
    this.api.disponibilite('ACTIVITE', this.idProduit()).subscribe({
      next: (d) => {
        this.dispo.set(d);
        this.ajuster(this.places());
      },
      error: () => this.erreur.set('Cette expérience ne peut pas être réservée pour le moment (places inconnues).'),
    });
  }

  ajuster(valeur: number) {
    const n = Math.min(Math.max(Math.trunc(Number(valeur)) || 1, 1), this.maximum());
    this.noms.update((noms) => Array.from({ length: n }, (_, i) => noms[i] ?? ''));
  }

  nommer(rang: number, nom: string) {
    this.noms.update((noms) => noms.map((n, i) => (i === rang ? nom : n)));
  }

  confirmer(d: DisponibiliteResponse) {
    const idClient = this.session.utilisateur()?.id;
    if (this.envoi() || idClient === undefined) return;
    const participants = this.noms().map((n) => n.trim());
    const valide = nomComplet(2, 50);
    if (participants.some((n) => !n || valide({ value: n } as AbstractControl))) {
      this.erreur.set('Indiquez le prénom et le nom de chaque voyageur.');
      return;
    }
    if (participantsDistincts({ value: participants } as AbstractControl)) {
      this.erreur.set('Deux voyageurs ont le même nom.');
      return;
    }
    this.envoi.set(true);
    this.erreur.set('');
    this.api.creerReservation({
      idClient, typeReservation: 'ACTIVITE', idActivite: this.idProduit(), idOffre: null,
      nombrePlaces: participants.length, nombreAdultes: participants.length, nombreEnfants: 0, participants,
      dateExperience: d.datePrevue ? `${d.datePrevue}T12:00:00` : null,
    }).subscribe({
      next: (r) => { this.faite.set(r); this.envoi.set(false); },
      error: (e: HttpErrorResponse) => {
        this.erreur.set(e.error?.detail ?? e.error?.message ?? 'La réservation n’a pas pu être créée.');
        this.envoi.set(false);
      },
    });
  }
}
