import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../ms1-users/session';
import {
  PRIORITES, Reclamation, Reclamations, STATUTS, Statut, TAILLE_PAGE, categorie, messageErreur, numero,
} from './reclamations.service';

/** Administrateur : toutes les réclamations, par statut. */
@Component({
  selector: 'app-admin-reclamations',
  imports: [RouterLink, DatePipe],
  templateUrl: './admin-reclamations.html',
  styleUrl: './reclamations.scss',
})
export class AdminReclamations {
  private readonly api = inject(Reclamations);
  private readonly session = inject(Session);

  readonly statuts = STATUTS;
  readonly priorites = PRIORITES;
  readonly categorie = categorie;
  readonly numero = numero;
  readonly filtres: [Statut | '', string][] = [['', 'Toutes'], ...(Object.entries(STATUTS) as [Statut, string][])];
  readonly connecte = computed(() => this.session.utilisateur() !== null);

  readonly filtre = signal<Statut | ''>('');
  readonly liste = signal<Reclamation[]>([]);
  readonly noms = signal(new Map<number, string>());
  readonly chargement = signal(false);
  readonly erreur = signal('');
  readonly encore = signal(false);
  private page = 0;
  private demande = 0;

  constructor() {
    effect(() => {
      if (!this.connecte()) return;
      untracked(() => {
        this.charger();
        // Sans MS1, la liste reste utilisable avec les identifiants.
        this.api.comptes().subscribe({
          next: (comptes) => this.noms.set(new Map(comptes.map((c) => [c.id, [c.prenom, c.nom].filter(Boolean).join(' ')]))),
          error: () => {},
        });
      });
    });
  }

  filtrer(statut: Statut | '') {
    this.filtre.set(statut);
    this.liste.set([]);
    this.charger();
  }

  charger(page = 0) {
    const demande = ++this.demande;
    this.chargement.set(true);
    this.erreur.set('');
    this.api.toutes(this.filtre(), page).subscribe({
      next: (recues) => {
        if (demande !== this.demande) return;
        this.page = page;
        this.liste.update((actuelles) => (page ? [...actuelles, ...recues] : recues));
        this.encore.set(recues.length === TAILLE_PAGE);
        this.chargement.set(false);
      },
      error: (e: HttpErrorResponse) => {
        if (demande !== this.demande) return;
        this.erreur.set(messageErreur(e));
        this.chargement.set(false);
      },
    });
  }

  suite() {
    this.charger(this.page + 1);
  }

  auteur(id: number) {
    return this.noms().get(id) || `Utilisateur n° ${id}`;
  }
}
