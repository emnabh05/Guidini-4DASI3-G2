import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Session } from '../ms1-users/session';
import { Recommandations } from './recommandations';

const API = 'http://localhost:8080/api';

interface Proposition { idProduit: number; titre: string; destination: string; prix: number | null; raison: string; }
interface Reponse { source: 'IA' | 'SECOURS'; reponse: string; propositions: Proposition[]; }
interface Echange { question: string; reponse?: Reponse; erreur?: string; }

/** Discussion avec l'assistant de MS5 (modèle Ollama local, moteur de score en secours). */
@Component({
  selector: 'app-assistant',
  imports: [FormsModule, RouterLink],
  template: `
    @if (idTouriste() !== null) {
      @if (ouvert()) {
        <section class="fenetre" aria-label="Assistant Guidini">
          <header>
            <b>Assistant Guidini</b>
            <button type="button" aria-label="Fermer" (click)="ouvert.set(false)">✕</button>
          </header>
          <div class="fil" aria-live="polite">
            <p class="bulle ia">Bonjour ! Dites-moi ce que vous aimeriez faire, par exemple « une sortie dans le désert à moins de 100 DT ».</p>
            @for (e of echanges(); track $index) {
              <p class="bulle moi">{{ e.question }}</p>
              @if (e.reponse; as r) {
                <div class="bulle ia">
                  <p>{{ r.reponse }}</p>
                  @for (p of r.propositions; track p.idProduit) {
                    <a class="proposition" [routerLink]="['/touriste/catalogue/produits', p.idProduit]" (click)="ouvert.set(false)">
                      <b>{{ p.titre }}</b>
                      <span>📍 {{ p.destination }}@if (p.prix != null) { · {{ p.prix }} DT }</span>
                      <small>{{ p.raison }}</small>
                    </a>
                  }
                  <small class="source">{{ r.source === 'IA' ? 'Réponse de l\\'IA' : 'Mode secours, sans IA' }}</small>
                </div>
              } @else if (e.erreur) {
                <p class="bulle ia erreur" role="alert">{{ e.erreur }}</p>
              } @else {
                <p class="bulle ia">Je cherche…</p>
              }
            }
          </div>
          <form (ngSubmit)="envoyer()">
            <input name="message" [(ngModel)]="message" maxlength="500" autocomplete="off"
                   aria-label="Votre demande" placeholder="Votre demande…" />
            <button type="submit" [disabled]="envoi() || !message.trim()">Envoyer</button>
          </form>
        </section>
      } @else {
        <button type="button" class="ouvrir" (click)="ouvert.set(true)">✨ Assistant</button>
      }
    }
  `,
  styles: `
    .ouvrir, .fenetre { position: fixed; right: 18px; bottom: 74px; z-index: 1500; }
    .ouvrir { border: 0; border-radius: 999px; padding: 14px 22px; background: var(--orange); color: #fff; font-weight: 600;
              font-size: 1rem; box-shadow: 0 8px 24px rgba(11,42,111,.3); }
    .fenetre { display: flex; flex-direction: column; width: min(380px, calc(100vw - 40px)); height: min(540px, calc(100dvh - 94px));
               background: #fff; border-radius: 16px; overflow: hidden; box-shadow: 0 16px 48px rgba(11,42,111,.3); }
    header { display: flex; justify-content: space-between; align-items: center; padding: 14px 18px; background: var(--navy); color: #fff; }
    header button { border: 0; background: none; color: #fff; font-size: 1rem; }
    .fil { flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; padding: 14px; background: var(--bg); }
    .bulle { max-width: 88%; padding: 10px 14px; border-radius: 14px; font-size: .9rem; line-height: 1.45; }
    .ia { align-self: flex-start; background: #fff; color: var(--sand-text); border: 1px solid #e3e8f3; }
    .moi { align-self: flex-end; background: var(--navy); color: #fff; }
    .erreur { color: #b42318; }
    .proposition { display: flex; flex-direction: column; gap: 2px; margin-top: 8px; padding: 8px 10px; border-radius: 10px;
                   background: #fff2e2; border: 1px solid #f4b073; }
    .proposition span, .proposition small { font-size: .8rem; }
    .source { display: block; margin-top: 8px; color: #7a8297; font-size: .72rem; }
    form { display: flex; gap: 8px; padding: 12px; border-top: 1px solid #e3e8f3; }
    input { flex: 1; min-width: 0; padding: 10px 12px; border: 1px solid #cfd6e6; border-radius: 10px; font: inherit; font-size: .9rem; }
    form button { border: 0; border-radius: 10px; padding: 0 14px; background: var(--orange); color: #fff; font-weight: 600; }
    form button:disabled { opacity: .45; cursor: not-allowed; }
  `,
})
export class Assistant {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly recommandations = inject(Recommandations);

  /** Réservé aux touristes connectés. */
  readonly idTouriste = computed(() => {
    const u = this.session.utilisateur();
    return u?.role === 'TOURISTE' ? u.id : null;
  });
  readonly ouvert = signal(false);
  readonly envoi = signal(false);
  readonly echanges = signal<Echange[]>([]);
  message = '';

  constructor() {
    // Un autre compte ne doit pas voir la discussion précédente.
    effect(() => {
      this.idTouriste();
      untracked(() => { this.echanges.set([]); this.ouvert.set(false); });
    });
  }

  envoyer() {
    const question = this.message.trim();
    const idTouriste = this.idTouriste();
    if (!question || idTouriste === null || this.envoi()) return;
    this.message = '';
    this.recommandations.rechercher(idTouriste, question);
    this.envoi.set(true);
    const rang = this.echanges().length;
    this.echanges.update((liste) => [...liste, { question }]);
    const completer = (suite: Partial<Echange>) => {
      this.envoi.set(false);
      this.echanges.update((liste) => liste.map((e, i) => (i === rang ? { ...e, ...suite } : e)));
    };
    this.http.post<Reponse>(`${API}/recommandations/assistant`, { idTouriste, message: question }).subscribe({
      next: (reponse) => completer({ reponse }),
      error: () => completer({ erreur: "L'assistant ne répond pas pour le moment. Réessayez plus tard." }),
    });
  }
}
