import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../ms1-users/session';
import { STATUTS_CONFLIT, TYPES_CONFLIT } from './conflits.service';
import { Conflit, Reclamation, Reclamations, STATUTS, TAILLE_PAGE, categorie, messageErreur } from './reclamations.service';

/** Espace touriste : ses réclamations et ses conflits. */
@Component({
  selector: 'app-mes-reclamations',
  imports: [RouterLink, DatePipe],
  templateUrl: './mes-reclamations.html',
  styleUrl: './reclamations.scss',
})
export class MesReclamations {
  private readonly api = inject(Reclamations);
  private readonly session = inject(Session);

  readonly statuts = STATUTS;
  readonly statutsConflit: Record<string, string> = STATUTS_CONFLIT;
  readonly typesConflit = TYPES_CONFLIT;
  readonly categorie = categorie;
  readonly connecte = computed(() => this.session.utilisateur() !== null);

  readonly onglet = signal<'reclamations' | 'conflits'>('reclamations');
  readonly liste = signal<Reclamation[]>([]);
  readonly conflits = signal<Conflit[]>([]);
  readonly chargement = signal(false);
  readonly erreur = signal('');
  readonly encore = signal(false);
  private page = 0;

  constructor() {
    effect(() => {
      if (this.connecte()) untracked(() => this.charger());
    });
  }

  charger(page = 0) {
    this.chargement.set(true);
    this.erreur.set('');
    this.api.mesReclamations(page).subscribe({
      next: (recues) => {
        this.page = page;
        this.liste.update((actuelles) => (page ? [...actuelles, ...recues] : recues));
        this.encore.set(recues.length === TAILLE_PAGE);
        this.chargement.set(false);
      },
      error: (e: HttpErrorResponse) => {
        this.erreur.set(messageErreur(e));
        this.chargement.set(false);
      },
    });
    // Le compteur de l'onglet : une panne des conflits ne masque pas les réclamations.
    if (!page) this.api.mesConflits().subscribe({ next: (c) => this.conflits.set(c), error: () => this.conflits.set([]) });
  }

  suite() {
    this.charger(this.page + 1);
  }
}
