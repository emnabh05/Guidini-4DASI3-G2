import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, firstValueFrom } from 'rxjs';
import { Session } from '../ms1-users/session';
import { Conflit, Reclamation, Reclamations, STATUTS } from './reclamations.service';

const API_CONFLITS = 'http://localhost:8080/api/conflits';
const STATUTS_CONFLIT: Record<string, string> = {
  OUVERT: 'Ouvert', EN_MEDIATION: 'En médiation', RESOLU: 'Résolu', REJETE: 'Rejeté', RETIRE: 'Retiré',
};

export type TypeDossier = 'reclamations' | 'conflits';
export interface Dossier { type: TypeDossier; id: number; reference: string; titre: string; statut: string; date: string; }
interface Echange { deMoi: boolean; auteur: string; texte: string; date: string; }
interface ConflitDetail extends Conflit {
  description: string; plaignantId: number; decisionAdmin: string | null;
  messages: { auteurId: number; auteurRole: string; contenu: string; creeLe: string }[];
}

/** Onglets « Réclamations » et « Conflits » de la messagerie : la liste, puis le dossier présenté comme une discussion. */
@Component({
  selector: 'app-messagerie-dossiers',
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './messagerie-dossiers.html',
  styleUrl: './messagerie.scss',
})
export class MessagerieDossiers {
  private readonly http = inject(HttpClient);
  private readonly reclamations = inject(Reclamations);
  private readonly session = inject(Session);

  readonly type = input.required<TypeDossier>();
  /** Dossier à afficher ; absent : la liste. */
  readonly dossier = input<Dossier | null>(null);
  readonly recherche = input('');
  readonly choisi = input<Dossier | null>(null);
  readonly choisir = output<Dossier>();
  readonly fermer = output<void>();

  readonly liste = signal<Dossier[] | null>(null);
  readonly echanges = signal<Echange[] | null>(null);
  readonly erreur = signal('');
  readonly texte = signal('');
  readonly envoi = signal(false);
  readonly ouvert = signal(false);

  private readonly role = computed(() => this.session.utilisateur()?.role);
  readonly filtres = computed(() => {
    const mots = this.recherche().trim().toLowerCase();
    return (this.liste() ?? []).filter((d) => `${d.reference} ${d.titre}`.toLowerCase().includes(mots));
  });
  /** Page complète de la réclamation ; elle n'existe que pour les touristes et l'administration. */
  readonly lien = computed(() => {
    const d = this.dossier();
    const espace = { TOURISTE: '/touriste', ADMIN: '/admin' }[this.role() as string];
    return d?.type === 'reclamations' && espace ? [espace, 'reclamations', d.id] : null;
  });

  constructor() {
    effect(() => {
      const [type, dossier] = [this.type(), this.dossier()];
      void (dossier ? this.lire(dossier) : this.lister(type));
    });
  }

  private async lister(type: TypeDossier) {
    this.liste.set(null);
    this.erreur.set('');
    const admin = this.role() === 'ADMIN';
    const source: Observable<(Reclamation | Conflit)[]> = type === 'reclamations'
      ? (admin ? this.reclamations.toutes('', 0) : this.reclamations.mesReclamations(0))
      : (admin ? this.http.get<Conflit[]>(API_CONFLITS) : this.reclamations.mesConflits());
    try {
      const lignes = await firstValueFrom(source);
      if (type !== this.type()) return;
      this.liste.set(lignes.map((l) => ({
        type, id: l.id, date: l.creeLe, titre: 'sujet' in l ? l.sujet : l.objet,
        reference: `${type === 'reclamations' ? 'REC' : 'CONF'}-${String(l.id).padStart(4, '0')}`,
        statut: 'sujet' in l ? STATUTS[l.statut] : STATUTS_CONFLIT[l.statut] ?? l.statut,
      })));
    } catch {
      if (type === this.type()) this.erreur.set('Liste indisponible. Réessayez plus tard.');
    }
  }

  private async lire(dossier: Dossier) {
    this.echanges.set(null);
    this.erreur.set('');
    this.texte.set('');
    this.ouvert.set(false);
    const moi = this.session.utilisateur()?.id;
    const admin = this.role() === 'ADMIN';
    try {
      let echanges: Echange[];
      if (dossier.type === 'reclamations') {
        const r = await firstValueFrom(this.reclamations.detail(dossier.id));
        echanges = [{ deMoi: r.auteurId === moi, auteur: 'Auteur de la réclamation', texte: r.description, date: r.creeLe }];
        if (r.reponse) echanges.push({ deMoi: admin, auteur: 'Support Guidini', texte: r.reponse, date: r.historique?.at(-1)?.creeLe ?? '' });
      } else {
        const c = await firstValueFrom(this.http.get<ConflitDetail>(`${API_CONFLITS}/${dossier.id}`));
        const auteur = (id: number, role?: string) => role === 'ADMIN' ? 'Support Guidini' : id === c.plaignantId ? 'Plaignant' : 'Partie adverse';
        echanges = [{ deMoi: c.plaignantId === moi, auteur: 'Plaignant', texte: c.description, date: c.creeLe },
          ...c.messages.map((m) => ({ deMoi: m.auteurId === moi, auteur: auteur(m.auteurId, m.auteurRole), texte: m.contenu, date: m.creeLe }))];
        if (c.decisionAdmin) echanges.push({ deMoi: admin, auteur: 'Décision de Guidini', texte: c.decisionAdmin, date: '' });
        this.ouvert.set(['OUVERT', 'EN_MEDIATION'].includes(c.statut));
      }
      if (this.dossier() === dossier) this.echanges.set(echanges);
    } catch {
      if (this.dossier() === dossier) this.erreur.set('Dossier indisponible. Réessayez plus tard.');
    }
  }

  async envoyer() {
    const dossier = this.dossier();
    const contenu = this.texte().trim();
    if (!dossier || !contenu || this.envoi()) return;
    this.envoi.set(true);
    this.erreur.set('');
    try {
      await firstValueFrom(this.http.post(`${API_CONFLITS}/${dossier.id}/messages`, { contenu }));
      await this.lire(dossier);
    } catch {
      this.erreur.set('Message non envoyé. Réessayez.');
    } finally {
      this.envoi.set(false);
    }
  }
}
