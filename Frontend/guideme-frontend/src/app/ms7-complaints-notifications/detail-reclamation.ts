import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Session } from '../ms1-users/session';
import {
  PRIORITES, Piece, Reclamation, Reclamations, STATUTS, Statut, categorie, messageErreur, numero, tailleLisible,
} from './reclamations.service';

interface Etape { titre: string; texte: string; date: string | null; etat: 'fait' | 'actuel' | 'avenir'; }

const TITRES: Record<Statut, string> = {
  OUVERTE: 'Réclamation envoyée', EN_COURS: 'En cours de traitement', RESOLUE: 'Résolue',
  REJETEE: 'Rejetée', ANNULEE: 'Annulée',
};

/** Une réclamation : son contenu, ses pièces jointes et l'historique de son traitement. */
@Component({
  selector: 'app-detail-reclamation',
  imports: [RouterLink, DatePipe],
  templateUrl: './detail-reclamation.html',
  styleUrl: './reclamations.scss',
})
export class DetailReclamation {
  protected readonly api = inject(Reclamations);
  private readonly session = inject(Session);

  readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly statuts = STATUTS;
  readonly priorites = PRIORITES;
  readonly categorie = categorie;
  readonly numero = numero;
  readonly taille = tailleLisible;
  readonly connecte = computed(() => this.session.utilisateur() !== null);
  readonly refusees: string[] = history.state?.refusees ?? [];

  readonly reclamation = signal<Reclamation | null>(null);
  readonly erreur = signal('');
  readonly confirmation = signal(false);
  readonly envoi = signal(false);

  /** Étapes franchies, puis celles qui restent tant que la réclamation est ouverte. */
  readonly etapes = computed<Etape[]>(() => {
    const r = this.reclamation();
    if (!r) return [];
    const faites: Etape[] = (r.historique ?? []).map((h) => ({
      titre: TITRES[h.nouveauStatut], texte: h.commentaire ?? '', date: h.creeLe, etat: 'fait' }));
    const avenir = (titre: string, texte: string): Etape => ({ titre, texte, date: null, etat: 'avenir' });
    if (r.statut === 'OUVERTE') {
      faites.push({ titre: 'En attente de traitement', texte: 'Votre réclamation sera traitée par notre équipe.',
        date: null, etat: 'actuel' });
      faites.push(avenir('En cours de traitement', "Analyse par l'administrateur."));
    }
    if (r.statut === 'OUVERTE' || r.statut === 'EN_COURS') {
      faites.push(avenir('Résolue', 'Une réponse vous sera communiquée ici.'));
    }
    return faites;
  });

  constructor() {
    effect(() => {
      if (this.connecte()) untracked(() => this.charger());
    });
  }

  charger() {
    this.erreur.set('');
    this.api.detail(this.id).subscribe({
      next: (r) => this.reclamation.set(r),
      error: (e: HttpErrorResponse) => this.erreur.set(messageErreur(e)),
    });
  }

  annuler() {
    this.envoi.set(true);
    this.api.annuler(this.id).subscribe({
      next: () => { this.envoi.set(false); this.confirmation.set(false); this.charger(); },
      error: (e: HttpErrorResponse) => {
        this.envoi.set(false);
        this.confirmation.set(false);
        this.erreur.set(messageErreur(e));
      },
    });
  }

  telecharger(p: Piece) {
    this.api.telecharger(this.id, p).subscribe({
      next: (contenu) => {
        const url = URL.createObjectURL(contenu);
        const lien = document.createElement('a');
        lien.href = url;
        lien.download = p.nom;
        lien.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: () => this.erreur.set('Le téléchargement a échoué.'),
    });
  }
}
