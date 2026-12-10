import { Component, ElementRef, effect, inject, signal, viewChild } from '@angular/core';
import { Dialogues } from './dialogue.service';

/** Affiche la popup demandée par le service Dialogues (placé une fois dans App). */
@Component({
  selector: 'app-dialogue',
  templateUrl: './dialogue.html',
  styleUrl: './dialogue.scss',
})
export class Dialogue {
  readonly dialogues = inject(Dialogues);
  readonly texte = signal('');
  private readonly boite = viewChild<ElementRef<HTMLDialogElement>>('boite');

  constructor() {
    // <dialog> modal : le navigateur gère le focus et la touche Échap.
    effect(() => {
      const el = this.boite()?.nativeElement;
      if (el && !el.open) {
        this.texte.set('');
        el.showModal();
      }
    });
  }

  /**
   * Clic sur le fond (hors de la boîte) : on ferme. Ne rien renvoyer : une expression `false`
   * dans (click) ferait appeler preventDefault() par Angular et bloquerait le bouton de validation.
   */
  clicFond(e: MouseEvent, boite: HTMLDialogElement): void {
    if (e.target === boite) this.annuler();
  }

  annuler(e?: Event) {
    e?.preventDefault();
    this.dialogues.fermer(null);
  }

  valider() {
    const q = this.dialogues.question();
    if (q?.champ && !this.texte().trim()) return;
    this.dialogues.fermer(this.texte().trim());
  }
}
