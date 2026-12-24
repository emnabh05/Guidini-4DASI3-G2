import { HttpClient } from '@angular/common/http';
import { Component, effect, inject, signal, untracked } from '@angular/core';
import { Session } from '../ms1-users/session';
import { Recommandations } from './recommandations';

/** Les routes MS5 passent par l'API Gateway ; le jeton est ajouté par l'intercepteur d'authentification. */
const API = 'http://localhost:8080/api';

interface Centre { code: string; libelle: string; }

const ICONES: Record<string, string> = {
  DESERT: '🐪', PLAGE: '🏖️', CULTURE: '🏛️', AVENTURE: '🧗', NATURE: '🌿', GASTRONOMIE: '🍽️', BIEN_ETRE: '💆',
};

/**
 * À la première visite d'un touriste, lui demande ses centres d'intérêt pour que MS5 personnalise ses
 * recommandations dès le départ. N'apparaît plus une fois le choix enregistré ou l'étape passée.
 */
@Component({
  selector: 'app-choix-interets',
  template: `
    @if (visible()) {
      <div class="voile">
        <section class="carte" role="dialog" aria-modal="true" aria-labelledby="titre-interets">
          <h2 id="titre-interets">Qu'est-ce qui vous fait voyager ?</h2>
          <p>Choisissez vos centres d'intérêt pour recevoir de meilleures recommandations.</p>
          <div class="choix">
            @for (centre of centres(); track centre.code) {
              <button type="button" class="puce" [class.active]="choisis().has(centre.code)"
                      [attr.aria-pressed]="choisis().has(centre.code)" (click)="basculer(centre.code)">
                <span aria-hidden="true">{{ choisis().has(centre.code) ? '✓' : icone(centre.code) }}</span>
                {{ centre.libelle }}
              </button>
            }
          </div>
          @if (erreur()) { <p class="erreur" role="alert">{{ erreur() }}</p> }
          <div class="actions">
            <button type="button" class="passer" (click)="passer()">Passer</button>
            <button type="button" class="suivant" [disabled]="!choisis().size || envoi()" (click)="valider()">
              {{ envoi() ? 'Enregistrement…' : 'Suivant' }}
            </button>
          </div>
        </section>
      </div>
    }
  `,
  styles: `
    .voile { position: fixed; inset: 0; z-index: 2000; display: grid; place-items: center; padding: 16px;
             background: rgba(11, 42, 111, .55); }
    .carte { width: min(520px, 100%); max-height: 90dvh; overflow-y: auto; padding: 28px; border-radius: 20px;
             background: #fff; box-shadow: 0 20px 60px rgba(11, 42, 111, .3); }
    h2 { font-size: 1.6rem; line-height: 1.25; color: var(--navy); }
    p { margin-top: 8px; color: #5b6478; }
    .choix { display: flex; flex-wrap: wrap; gap: 12px; margin: 24px 0; }
    .puce { display: inline-flex; align-items: center; gap: 8px; padding: 12px 18px; border-radius: 999px;
            border: 1px solid #dde3f0; background: #fff; color: var(--sand-text); font-weight: 600; }
    .puce.active { border-color: var(--orange); background: var(--orange); color: #fff; }
    .actions { display: flex; gap: 12px; }
    .actions button { flex: 1; padding: 13px; border: 0; border-radius: 12px; font-weight: 600; font-size: 1rem; }
    .passer { background: #eef1f7; color: var(--sand-text); }
    .suivant { background: var(--orange); color: #fff; }
    .suivant:disabled { opacity: .45; cursor: not-allowed; }
    .erreur { color: #b42318; margin: 0 0 12px; }
  `,
})
export class ChoixInterets {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly recommandations = inject(Recommandations);

  readonly visible = signal(false);
  readonly centres = signal<Centre[]>([]);
  readonly choisis = signal<ReadonlySet<string>>(new Set());
  readonly envoi = signal(false);
  readonly erreur = signal('');

  private idTouriste: number | null = null;

  constructor() {
    effect(() => {
      const utilisateur = this.session.utilisateur();
      const id = utilisateur?.role === 'TOURISTE' ? utilisateur.id : null;
      untracked(() => this.verifier(id));
    });
    effect(() => {
      if (this.recommandations.demandeChoix()) untracked(() => this.rouvrir());
    });
  }

  /** Ouvert depuis le menu : les intérêts déjà choisis sont cochés. */
  private rouvrir() {
    const id = this.idTouriste;
    if (id === null) return;
    this.erreur.set('');
    this.http.get<{ interetsChoisis: string[] }>(`${API}/touristes/${id}/interets`).subscribe({
      next: (profil) => this.http.get<Centre[]>(`${API}/centres-interet`).subscribe({
        next: (centres) => {
          if (this.idTouriste !== id) return;
          this.choisis.set(new Set(profil.interetsChoisis));
          this.centres.set(centres);
          this.visible.set(true);
        },
        error: () => alert('Le service de recommandation ne répond pas. Réessayez plus tard.'),
      }),
      error: () => alert('Le service de recommandation ne répond pas. Réessayez plus tard.'),
    });
  }

  icone(code: string) {
    return ICONES[code] ?? '✨';
  }

  basculer(code: string) {
    const suivants = new Set(this.choisis());
    if (!suivants.delete(code)) suivants.add(code);
    this.choisis.set(suivants);
  }

  valider() {
    this.envoi.set(true);
    this.erreur.set('');
    this.http.put(`${API}/touristes/${this.idTouriste}/interets`, { interets: [...this.choisis()] }).subscribe({
      next: () => {
        this.envoi.set(false);
        this.visible.set(false);
        this.recommandations.version.update((v) => v + 1);
      },
      error: () => {
        this.envoi.set(false);
        this.erreur.set("Enregistrement impossible pour le moment. Réessayez ou passez cette étape.");
      },
    });
  }

  /** Mémorisé sur cet appareil pour ne pas reposer la question à chaque visite. */
  passer() {
    localStorage.setItem(this.cle(), '1');
    this.visible.set(false);
  }

  private cle() {
    return `guidini.interets.passe.${this.idTouriste}`;
  }

  private verifier(id: number | null) {
    if (id === this.idTouriste) return; // le jeton est rafraîchi régulièrement : on ne redemande pas
    this.idTouriste = id;
    this.visible.set(false);
    this.choisis.set(new Set());
    this.erreur.set('');
    if (id === null || localStorage.getItem(this.cle())) return;

    // Si MS5 ne répond pas, on ne gêne pas la visite : la question reviendra plus tard.
    this.http.get<{ interetsChoisis: string[] }>(`${API}/touristes/${id}/interets`).subscribe({
      next: (profil) => {
        if (profil.interetsChoisis.length || this.idTouriste !== id) return;
        this.http.get<Centre[]>(`${API}/centres-interet`).subscribe({
          next: (centres) => {
            if (this.idTouriste !== id || !centres.length) return;
            this.centres.set(centres);
            this.visible.set(true);
          },
          error: () => {},
        });
      },
      error: () => {},
    });
  }
}
