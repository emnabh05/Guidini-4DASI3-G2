import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FullCalendarModule } from '@fullcalendar/angular';
import type { CalendarOptions, EventInput } from '@fullcalendar/core';
import fr from '@fullcalendar/core/locales/fr';
import dayGrid from '@fullcalendar/daygrid';
import interaction from '@fullcalendar/interaction';
import list from '@fullcalendar/list';
import { finalize } from 'rxjs';
import { ReservationResponse, ReservationsApi } from './reservations-api';

const HEURE = 60 * 60 * 1000;
const COULEURS = { activite: '#1b7a4b', prelevement: '#2058d8', especes: '#b45309', remboursement: '#a8323a' };

/** Jour local au format AAAA-MM-JJ, `heures` heures avant une date. */
function jourAvant(date: string, heures = 0): string {
  return new Date(Date.parse(date) - heures * HEURE).toLocaleDateString('sv-SE');
}

/** Calendrier du touriste : ses activités et toutes les dates qui concernent son argent. */
@Component({
  selector: 'app-calendrier-reservations',
  imports: [FullCalendarModule, FormsModule, DecimalPipe],
  templateUrl: './calendrier-reservations.html',
  styleUrl: './calendrier-reservations.scss',
})
export class CalendrierReservations {
  private readonly api = inject(ReservationsApi);
  readonly reservations = input.required<ReservationResponse[]>();
  readonly titres = input<Record<number, string>>({});
  readonly payes = input<Record<number, number>>({});
  readonly modifiee = output<ReservationResponse>();

  readonly aujourdhui = new Date().toLocaleDateString('sv-SE');
  readonly couleurs = COULEURS;
  readonly choisieId = signal<number | null>(null);
  readonly choisie = computed(() => this.reservations().find((r) => r.idReservation === this.choisieId()) ?? null);
  readonly nouvelleDate = signal('');
  readonly envoi = signal(false);
  readonly message = signal('');
  readonly erreur = signal('');

  readonly evenements = computed<EventInput[]>(() => this.reservations().flatMap((r) => {
    if (r.statut !== 'CONFIRMEE') return [];
    const id = r.idReservation;
    const titre = this.titre(r);
    const evenements: EventInput[] = [];
    if (r.dateExperience) {
      evenements.push({ id: `a${id}`, title: titre, start: jourAvant(r.dateExperience), allDay: true,
        color: COULEURS.activite, extendedProps: { id } });
      if (r.statutPaiement === 'VALIDE') {
        evenements.push({ id: `r${id}`, title: `Fin du remboursement · ${titre}`, start: jourAvant(r.dateExperience, 48),
          allDay: true, color: COULEURS.remboursement, extendedProps: { id } });
      }
    }
    if (r.datePrelevement) {
      evenements.push({ id: `p${id}`, title: `Prélèvement ${this.solde(r).toLocaleString('fr-TN')} DT · ${titre}`,
        start: jourAvant(r.datePrelevement), allDay: true, color: COULEURS.prelevement, startEditable: true,
        extendedProps: { id } });
    }
    if (r.dateLimitePaiement) {
      evenements.push({ id: `e${id}`, title: `Payer à l’agence · ${titre}`, start: jourAvant(r.dateLimitePaiement),
        allDay: true, color: COULEURS.especes, extendedProps: { id } });
    }
    return evenements;
  }));

  readonly options = computed<CalendarOptions>(() => ({
    plugins: [dayGrid, interaction, list], locale: fr,
    initialView: window.innerWidth < 650 ? 'listMonth' : 'dayGridMonth',
    initialDate: this.dateInitiale(),
    headerToolbar: { left: 'prev,next today', center: 'title', right: 'dayGridMonth,listMonth' },
    buttonText: { today: 'Aujourd’hui', month: 'Mois', list: 'Liste' },
    fixedWeekCount: false, dayMaxEvents: 3, height: 'auto', noEventsContent: 'Aucune date ce mois-ci',
    eventClick: ({ event }) => this.ouvrir(Number(event.extendedProps['id'])),
    eventAllow: (cible, event) => {
      const r = this.trouver(Number(event?.extendedProps['id']));
      return !!r && cible.startStr >= this.aujourdhui && cible.startStr <= this.limite(r);
    },
    eventDrop: ({ event, revert }) => this.deplacer(Number(event.extendedProps['id']), event.startStr, revert),
  }));

  /** Ouvre le calendrier sur la prochaine échéance ou activité à venir. */
  private dateInitiale(): string {
    const prochaine = this.evenements()
      .map((evenement) => evenement.start)
      .filter((date): date is string => typeof date === 'string' && date >= this.aujourdhui)
      .sort()[0];
    return prochaine || this.aujourdhui;
  }

  private trouver(id: number) { return this.reservations().find((r) => r.idReservation === id); }

  titre(r: ReservationResponse) { return this.titres()[r.idReservation] || r.numeroReservation; }

  solde(r: ReservationResponse) {
    return Math.max(0, r.montantTotal - (this.payes()[r.idReservation] || 0) - (r.montantSupplementaireEnAttente || 0));
  }

  /** Dernier jour possible pour le prélèvement : 72 h avant l’activité (MS3 le vérifie aussi). */
  limite(r: ReservationResponse) { return r.dateExperience ? jourAvant(r.dateExperience, 72) : ''; }

  ouvrir(id: number) {
    const r = this.trouver(id);
    this.choisieId.set(id);
    this.nouvelleDate.set(r?.datePrelevement ? jourAvant(r.datePrelevement) : '');
    this.message.set('');
    this.erreur.set('');
  }

  deplacer(id: number, date: string, annuler?: () => void) {
    if (!date || this.envoi()) { annuler?.(); return; }
    this.ouvrir(id);
    this.nouvelleDate.set(date);
    this.envoi.set(true);
    this.api.deplacerPrelevement(id, date).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: (maj) => {
        this.modifiee.emit(maj);
        this.message.set(date === this.aujourdhui
          ? 'Prélèvement simulé dans moins d’une minute. Recharge ensuite la page.'
          : `Prélèvement prévu le ${new Date(`${date}T12:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}.`);
      },
      error: (e: { error?: { message?: string; detail?: string } }) => {
        annuler?.();
        const r = this.trouver(id);
        this.nouvelleDate.set(r?.datePrelevement ? jourAvant(r.datePrelevement) : '');
        this.erreur.set(e.error?.message || e.error?.detail || 'La date n’a pas pu être modifiée. Réessaie.');
      },
    });
  }
}
