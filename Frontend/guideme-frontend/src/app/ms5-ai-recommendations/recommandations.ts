import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, map, of } from 'rxjs';
import { Session } from '../ms1-users/session';

const API = 'http://localhost:8080/api';

export interface Ligne { idProduit: number; raisons: string; }

/** Accès au fil personnalisé de MS5 (via la Gateway). Une panne de MS5 ne doit jamais bloquer la page. */
@Injectable({ providedIn: 'root' })
export class Recommandations {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);

  /** Touriste connecté, sinon null. Ne change pas quand le jeton est rafraîchi. */
  readonly idTouriste = computed(() => {
    const u = this.session.utilisateur();
    return u?.role === 'TOURISTE' ? u.id : null;
  });

  /** Augmente quand les intérêts changent : les pages affichées rechargent alors leur fil. */
  readonly version = signal(0);

  /** Augmente quand le touriste demande à revoir le choix de ses intérêts. */
  readonly demandeChoix = signal(0);

  fil(idTouriste: number) {
    return this.http.post<{ resultats: Ligne[] }>(`${API}/touristes/${idTouriste}/fil?limite=10`, null).pipe(
      map((r) => r.resultats),
      catchError(() => of<Ligne[]>([])),
    );
  }

  /**
   * Les actions du touriste font évoluer son profil ; sans touriste connecté, rien n'est envoyé.
   * MS5 retrouve les thèmes dans le texte : un texte sans thème connu ne change rien.
   */
  noter(type: 'VUE' | 'JAIME' | 'RECHERCHE', sujet: { idProduit: number } | { texte: string }) {
    const id = this.idTouriste();
    if (id === null) return;
    if ('texte' in sujet) {
      const texte = sujet.texte.trim().slice(0, 5000);
      if (!texte) return;
      sujet = { texte };
    }
    this.http.post(`${API}/touristes/${id}/interactions`, { type, ...sujet }).subscribe({ error: () => {} });
  }
}
