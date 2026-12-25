import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { catchError, map, of } from 'rxjs';

const API = 'http://localhost:8080/api';

export interface Ligne { idProduit: number; raisons: string; }

/** Accès au fil personnalisé de MS5 (via la Gateway). Une panne de MS5 ne doit jamais bloquer la page. */
@Injectable({ providedIn: 'root' })
export class Recommandations {
  private readonly http = inject(HttpClient);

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

  /** MS5 retrouve les thèmes dans le texte ; un texte sans thème connu ne change rien. */
  rechercher(idTouriste: number, texte: string) {
    this.http.post(`${API}/touristes/${idTouriste}/interactions`, { type: 'RECHERCHE', texte: texte.slice(0, 500) })
      .subscribe({ error: () => {} });
  }

  /** Les actions du touriste font évoluer son profil. */
  noter(idTouriste: number, type: 'VUE' | 'JAIME', idProduit: number) {
    this.http.post(`${API}/touristes/${idTouriste}/interactions`, { type, idProduit })
      .subscribe({ error: () => {} });
  }
}
