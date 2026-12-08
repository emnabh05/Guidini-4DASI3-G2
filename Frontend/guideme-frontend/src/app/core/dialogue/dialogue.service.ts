import { Injectable, signal } from '@angular/core';

export interface Question {
  titre: string;
  message: string;
  bouton: string;
  /** Bouton rouge pour les actions qui retirent quelque chose. */
  danger?: boolean;
  /** Si renseigné, la popup demande un texte obligatoire. */
  champ?: string;
}

/** Popups de l'application, à la place de confirm() et prompt() du navigateur. */
@Injectable({ providedIn: 'root' })
export class Dialogues {
  readonly question = signal<Question | null>(null);
  private repondre?: (reponse: string | null) => void;

  async confirmer(question: Question): Promise<boolean> {
    return (await this.ouvrir(question)) !== null;
  }

  /** Retourne le texte saisi, ou `null` si la personne annule. */
  saisir(question: Question & { champ: string }): Promise<string | null> {
    return this.ouvrir(question);
  }

  fermer(reponse: string | null) {
    this.question.set(null);
    this.repondre?.(reponse);
    this.repondre = undefined;
  }

  private ouvrir(question: Question) {
    this.fermer(null);
    this.question.set(question);
    return new Promise<string | null>((resolve) => (this.repondre = resolve));
  }
}
