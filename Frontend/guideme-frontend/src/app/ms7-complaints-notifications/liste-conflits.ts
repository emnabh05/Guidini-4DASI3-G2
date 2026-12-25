import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Session } from '../ms1-users/session';
import { Conflit, Conflits, STATUTS_CONFLIT, TYPES_CONFLIT, messageErreurConflit } from './conflits.service';

/** Liste des conflits : les siens (prestataire) ou tous, filtrés par statut (administrateur). */
@Component({
  selector: 'app-liste-conflits',
  imports: [RouterLink, DatePipe],
  templateUrl: './liste-conflits.html',
  styleUrl: './reclamations.scss',
})
export class ListeConflits {
  private readonly api = inject(Conflits);
  private readonly session = inject(Session);

  readonly base: string = inject(ActivatedRoute).snapshot.data['base'];
  readonly admin = this.base === '/admin';
  readonly statuts = STATUTS_CONFLIT;
  readonly types = TYPES_CONFLIT;
  readonly filtres: [string, string][] = [['', 'Tous'], ...Object.entries(STATUTS_CONFLIT)];
  readonly connecte = computed(() => this.session.utilisateur() !== null);

  readonly filtre = signal('');
  readonly liste = signal<Conflit[]>([]);
  readonly chargement = signal(false);
  readonly erreur = signal('');
  readonly encore = signal(false);
  private page = 0;
  private demande = 0;

  constructor() {
    effect(() => {
      if (this.connecte()) untracked(() => this.charger());
    });
  }

  filtrer(statut: string) {
    this.filtre.set(statut);
    this.liste.set([]);
    this.charger();
  }

  charger(page = 0) {
    const demande = ++this.demande;
    this.chargement.set(true);
    this.erreur.set('');
    (this.admin ? this.api.tous(this.filtre(), page) : this.api.mesConflits(page)).subscribe({
      next: (recus) => {
        if (demande !== this.demande) return;
        this.page = page;
        this.liste.update((actuels) => (page ? [...actuels, ...recus] : recus));
        this.encore.set(recus.length === 20);
        this.chargement.set(false);
      },
      error: (e: HttpErrorResponse) => {
        if (demande !== this.demande) return;
        this.erreur.set(messageErreurConflit(e));
        this.chargement.set(false);
      },
    });
  }

  suite() {
    this.charger(this.page + 1);
  }
}
