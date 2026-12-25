import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { Session } from '../ms1-users/session';
import {
  Conflit, Conflits, STATUTS_CONFLIT, StatutConflit, TYPES_CONFLIT, messageErreurConflit,
} from './conflits.service';

/** Un conflit : les échanges entre les parties et la décision de l'administrateur. */
@Component({
  selector: 'app-detail-conflit',
  imports: [RouterLink, DatePipe, FormsModule],
  templateUrl: './detail-conflit.html',
  styleUrl: './reclamations.scss',
})
export class DetailConflit {
  private readonly api = inject(Conflits);
  private readonly session = inject(Session);
  private readonly route = inject(ActivatedRoute);

  readonly id = Number(this.route.snapshot.paramMap.get('id'));
  readonly base: string = this.route.snapshot.data['base'];
  readonly liste = this.base === '/touriste' ? '/touriste/reclamations' : `${this.base}/conflits`;
  readonly statuts = STATUTS_CONFLIT;
  readonly types = TYPES_CONFLIT;
  readonly connecte = computed(() => this.session.utilisateur() !== null);
  readonly moi = computed(() => this.session.utilisateur()?.id);
  readonly admin = computed(() => this.session.utilisateur()?.role === 'ADMIN');

  readonly conflit = signal<Conflit | null>(null);
  readonly noms = signal<Record<number, string>>({});
  readonly erreur = signal('');
  readonly envoi = signal(false);
  readonly confirmation = signal(false);
  readonly ouvert = computed(() => ['OUVERT', 'EN_MEDIATION'].includes(this.conflit()?.statut ?? ''));
  message = '';
  decision = '';

  constructor() {
    effect(() => {
      if (this.connecte()) untracked(() => this.charger());
    });
  }

  charger() {
    this.api.detail(this.id).subscribe({
      next: (c) => {
        this.conflit.set(c);
        for (const id of [c.plaignantId, c.defendeurId]) {
          if (this.noms()[id]) continue;
          this.api.compte(id).subscribe({
            next: (u) => this.noms.update((n) => ({ ...n, [id]: [u.prenom, u.nom].filter(Boolean).join(' ') })),
            error: () => {},
          });
        }
      },
      error: (e: HttpErrorResponse) => this.erreur.set(messageErreurConflit(e)),
    });
  }

  nom(id: number) {
    if (id === this.moi()) return 'Vous';
    const c = this.conflit();
    const partie = c && (id === c.plaignantId || id === c.defendeurId);
    return partie ? this.noms()[id] || `Utilisateur n° ${id}` : 'Administrateur';
  }

  ecrire() {
    const contenu = this.message.trim();
    if (contenu) this.agir(this.api.ecrire(this.id, contenu), () => (this.message = ''));
  }

  retirer() {
    this.agir(this.api.retirer(this.id), () => this.confirmation.set(false));
  }

  arbitrer(statut: StatutConflit) {
    const decisionAdmin = this.decision.trim();
    if (statut !== 'EN_MEDIATION' && !decisionAdmin) {
      this.erreur.set('Écrivez la décision avant de résoudre ou rejeter.');
      return;
    }
    this.agir(this.api.administrer(this.id, statut === 'EN_MEDIATION' ? { statut } : { statut, decisionAdmin }),
      () => (this.decision = ''));
  }

  /** Une action à la fois ; la fiche est rechargée ensuite, y compris si le conflit a changé entre-temps. */
  private agir(action: Observable<unknown>, reussi: () => void) {
    if (this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set('');
    action.subscribe({
      next: () => { reussi(); this.envoi.set(false); this.charger(); },
      error: (e: HttpErrorResponse) => {
        this.envoi.set(false);
        this.erreur.set(messageErreurConflit(e));
        if (e.status === 409) this.charger();
      },
    });
  }
}
