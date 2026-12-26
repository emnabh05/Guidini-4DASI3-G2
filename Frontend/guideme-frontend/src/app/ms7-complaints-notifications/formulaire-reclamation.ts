import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { Session } from '../ms1-users/session';
import {
  CATEGORIES, Demande, MAX_PIECES, PRIORITES, Piece, Reclamations, TAILLE_MAX_PIECE, TYPES_PIECE,
  messageErreur, tailleLisible,
} from './reclamations.service';

interface Fichier { fichier: File; apercu: string | null; }

/** Dépôt d'une réclamation, ou modification tant qu'elle est en attente. */
@Component({
  selector: 'app-formulaire-reclamation',
  imports: [FormsModule, RouterLink],
  templateUrl: './formulaire-reclamation.html',
  styleUrl: './reclamations.scss',
})
export class FormulaireReclamation {
  private readonly api = inject(Reclamations);
  private readonly session = inject(Session);
  private readonly router = inject(Router);

  readonly categories = CATEGORIES;
  readonly priorites = Object.entries(PRIORITES);
  readonly taille = tailleLisible;
  readonly types = TYPES_PIECE.join(',');
  readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || null;
  readonly connecte = computed(() => this.session.utilisateur() !== null);

  demande: Demande = { sujet: '', description: '', categorie: 'PRODUIT', priorite: 'NORMALE', concerne: '' };
  readonly fichiers = signal<Fichier[]>([]);
  readonly existantes = signal<Piece[]>([]);
  readonly pret = signal(this.id === null);
  readonly envoi = signal(false);
  readonly erreur = signal('');

  constructor() {
    effect(() => {
      if (this.id && this.connecte()) untracked(() => this.charger(this.id!));
    });
    inject(DestroyRef).onDestroy(() => this.fichiers().forEach((f) => f.apercu && URL.revokeObjectURL(f.apercu)));
  }

  private charger(id: number) {
    this.api.detail(id).subscribe({
      next: (r) => {
        this.demande = { sujet: r.sujet, description: r.description, categorie: r.categorie,
          priorite: r.priorite, concerne: r.concerne ?? '' };
        this.existantes.set(r.pieces ?? []);
        this.pret.set(true);
      },
      error: (e: HttpErrorResponse) => this.erreur.set(messageErreur(e)),
    });
  }

  choisir(liste: FileList | null | undefined) {
    this.erreur.set('');
    for (const fichier of Array.from(liste ?? [])) {
      if (this.existantes().length + this.fichiers().length >= MAX_PIECES) {
        this.erreur.set(`${MAX_PIECES} pièces jointes au maximum.`);
        return;
      }
      if (!TYPES_PIECE.includes(fichier.type) || fichier.size > TAILLE_MAX_PIECE) {
        this.erreur.set(`« ${fichier.name} » refusé : images JPEG, PNG, WebP ou PDF de 5 Mo au maximum.`);
        continue;
      }
      const apercu = fichier.type.startsWith('image/') ? URL.createObjectURL(fichier) : null;
      this.fichiers.update((f) => [...f, { fichier, apercu }]);
    }
  }

  deposer(evenement: DragEvent) {
    evenement.preventDefault();
    this.choisir(evenement.dataTransfer?.files);
  }

  oublier(f: Fichier) {
    if (f.apercu) URL.revokeObjectURL(f.apercu);
    this.fichiers.update((liste) => liste.filter((x) => x !== f));
  }

  retirer(p: Piece) {
    this.api.retirerPiece(this.id!, p.id).subscribe({
      next: () => this.existantes.update((liste) => liste.filter((x) => x.id !== p.id)),
      error: (e: HttpErrorResponse) => this.erreur.set(messageErreur(e)),
    });
  }

  async envoyer(f: NgForm) {
    if (this.envoi()) return;
    const demande = { ...this.demande, sujet: this.demande.sujet.trim(), description: this.demande.description.trim(),
      concerne: this.demande.concerne.trim() };
    if (demande.sujet.length < 3 || demande.description.length < 10) {
      f.control.markAllAsTouched();
      this.erreur.set('Le sujet doit contenir au moins 3 caractères et la description au moins 10.');
      return;
    }
    this.envoi.set(true);
    this.erreur.set('');
    let id: number;
    try {
      id = (await firstValueFrom(this.id ? this.api.modifier(this.id, demande) : this.api.deposer(demande))).id;
    } catch (e) {
      this.erreur.set(messageErreur(e as HttpErrorResponse));
      this.envoi.set(false);
      return;
    }
    // La réclamation est enregistrée : une pièce refusée est signalée sur sa page, sans la déposer deux fois.
    const refusees: string[] = [];
    for (const { fichier } of this.fichiers()) {
      try {
        await firstValueFrom(this.api.joindre(id, fichier));
      } catch {
        refusees.push(fichier.name);
      }
    }
    await this.router.navigate(['/touriste/reclamations', id], { state: { refusees } });
  }
}
