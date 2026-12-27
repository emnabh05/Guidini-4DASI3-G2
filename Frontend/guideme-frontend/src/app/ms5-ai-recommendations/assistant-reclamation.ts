import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CATEGORIES, Reclamations, messageErreur, numero } from '../ms7-complaints-notifications/reclamations.service';
import { categorieReclamation } from './intentions';

/** Brouillon de réclamation préparé à partir du message ; rien n'est envoyé sans « Envoyer ». */
@Component({
  selector: 'app-assistant-reclamation',
  imports: [FormsModule, RouterLink],
  styleUrl: './assistant-carte.scss',
  template: `
    <div class="carte">
      <b>Réclamation</b>
      @if (envoyee(); as id) {
        <p>✅ Réclamation {{ numero(id) }} envoyée. Vous serez notifié de la réponse.</p>
        <a class="bouton" [routerLink]="['/touriste/reclamations', id]" (click)="ferme.emit()">Suivre ma réclamation</a>
      } @else {
        <label>Catégorie
          <select [(ngModel)]="categorie">
            @for (c of categories; track c.code) { <option [value]="c.code">{{ c.libelle }}</option> }
          </select>
        </label>
        <label>Sujet <input [(ngModel)]="sujet" maxlength="150" autocomplete="off" /></label>
        <label>Description <textarea [(ngModel)]="description" maxlength="4000" rows="3"></textarea></label>
        <button type="button" class="bouton" [disabled]="envoi()" (click)="envoyer()">{{ envoi() ? 'Envoi…' : 'Envoyer' }}</button>
      }
      @if (erreur()) { <p class="erreur" role="alert">{{ erreur() }}</p> }
    </div>
  `,
})
export class AssistantReclamation implements OnInit {
  private readonly api = inject(Reclamations);

  readonly message = input.required<string>();
  readonly ferme = output<void>();

  readonly categories = CATEGORIES;
  readonly numero = numero;
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly envoyee = signal<number | null>(null);
  categorie = 'AUTRE';
  sujet = '';
  description = '';

  ngOnInit() {
    this.categorie = categorieReclamation(this.message());
    this.sujet = this.message().slice(0, 80);
    this.description = this.message();
  }

  envoyer() {
    if (this.envoi()) return;
    const sujet = this.sujet.trim();
    const description = this.description.trim();
    if (sujet.length < 3 || description.length < 10) {
      this.erreur.set('Précisez le sujet (3 caractères) et la description (10 caractères au minimum).');
      return;
    }
    this.envoi.set(true);
    this.erreur.set('');
    this.api.deposer({ sujet, description, categorie: this.categorie, priorite: 'NORMALE', concerne: '' }).subscribe({
      next: (r) => { this.envoyee.set(r.id); this.envoi.set(false); },
      error: (e: HttpErrorResponse) => { this.erreur.set(messageErreur(e)); this.envoi.set(false); },
    });
  }
}
