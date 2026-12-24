import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';
import { Session } from '../ms1-users/session';

export interface Notification {
  id: string;
  type: string;
  titre: string;
  message: string;
  creeLe: string;
  lueLe: string | null;
}

@Injectable({ providedIn: 'root' })
export class NotificationsService {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);
  private readonly url = '/api/notifications';
  private revision = 0;
  readonly liste = signal<Notification[]>([]);
  readonly page = signal(0);
  readonly nonLues = signal(0);
  readonly panneau = signal(false);
  readonly toast = signal<{ titre: string; message: string } | null>(null);
  readonly erreur = signal('');
  readonly connecte = this.session.token.asReadonly();

  constructor() {
    effect((nettoyer) => {
      const token = this.connecte();
      const controle = new AbortController();
      nettoyer(() => controle.abort());
      this.revision++;
      this.liste.set([]);
      this.page.set(0);
      this.nonLues.set(0);
      this.toast.set(null);
      this.panneau.set(false);
      this.erreur.set('');
      if (token && typeof window !== 'undefined') void this.ecouter(token, controle.signal);
    });
  }

  afficherPage(page: number) {
    const token = this.connecte();
    if (token && page >= 0) {
      this.page.set(page);
      void this.synchroniser(token);
    }
  }

  async lire(id?: string) {
    const token = this.connecte();
    if (!token) return;
    const chemin = id ? `${encodeURIComponent(id)}/read` : 'read-all';
    try {
      await firstValueFrom(this.http.patch(`${this.url}/${chemin}`, null, { headers: this.entetes(token) }));
      await this.synchroniser(token);
    } catch {
      if (this.connecte() === token) this.erreur.set('Impossible de mettre à jour les notifications.');
    }
  }

  /** Supprime toutes les notifications de l'utilisateur connecté. */
  async supprimerTout() {
    const token = this.connecte();
    if (!token) return;
    try {
      await firstValueFrom(this.http.delete(this.url, { headers: this.entetes(token) }));
      this.page.set(0);
      await this.synchroniser(token);
    } catch {
      if (this.connecte() === token) this.erreur.set('Impossible de supprimer les notifications.');
    }
  }

  private async synchroniser(token: string) {
    const revision = ++this.revision;
    const options = { headers: this.entetes(token) };
    const page = this.page();
    try {
      const resultat = await firstValueFrom(forkJoin({
        liste: this.http.get<Notification[]>(this.url, page === 0 ? options : { ...options, params: { page } }),
        compteur: this.http.get<{ total: number }>(`${this.url}/unread-count`, options),
      }));
      if (revision !== this.revision || this.connecte() !== token) return false;
      this.liste.set(resultat.liste);
      this.nonLues.set(resultat.compteur.total);
      this.erreur.set('');
      return true;
    } catch (erreur) {
      if (revision === this.revision && this.connecte() === token) {
        this.erreur.set(erreur instanceof HttpErrorResponse && erreur.status === 401
          ? 'Reconnectez-vous pour consulter vos notifications.'
          : 'Le service de notifications est indisponible.');
      }
      return false;
    }
  }

  private async ecouter(token: string, signal: AbortSignal) {
    let premiereConnexion = true;
    await this.synchroniser(token);
    if (this.connecte() === token && this.nonLues() > 0) {
      this.toast.set({ titre: 'Notifications non lues', message: `Vous avez ${this.nonLues()} notification(s) à consulter.` });
    }

    while (!signal.aborted && this.connecte() === token) {
      try {
        const reponse = await fetch(`${this.url}/stream`, {
          headers: { Authorization: `Bearer ${token}`, Accept: 'text/event-stream' }, signal,
        });
        if (reponse.status === 401) {
          this.erreur.set('Reconnectez-vous pour consulter vos notifications.');
          return;
        }
        if (!reponse.ok || !reponse.body || !reponse.headers.get('content-type')?.includes('text/event-stream')) {
          throw new Error('Flux indisponible');
        }
        const avant = this.nonLues();
        const reprise = !premiereConnexion;
        premiereConnexion = false;
        void this.synchroniser(token).then((aJour) => {
          if (aJour && reprise && this.nonLues() > avant && !this.toast()) {
            this.toast.set({ titre: 'Nouvelles notifications', message: 'Consultez les notifications reçues pendant la coupure.' });
          }
        });
        await this.lireFlux(reponse.body, token, signal);
      } catch {
        if (signal.aborted) return;
      }
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
  }

  private async lireFlux(body: ReadableStream<Uint8Array>, token: string, signal: AbortSignal) {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    let tampon = '';
    try {
      while (!signal.aborted && this.connecte() === token) {
        const { done, value } = await reader.read();
        if (done || signal.aborted) return;
        tampon += decoder.decode(value, { stream: true });
        const messages = tampon.split('\n\n');
        tampon = messages.pop() ?? '';
        for (const message of messages) {
          if (message.startsWith('event: notification\n')) {
            const data = message.split('\n').find((ligne) => ligne.startsWith('data: '));
            if (!data) continue;
            const notification: Notification = JSON.parse(data.slice(6));
            this.toast.set({ titre: notification.titre, message: notification.message });
            void this.synchroniser(token);
          } else if (message.startsWith('event: lecture\n')) {
            void this.synchroniser(token);
          }
        }
      }
    } finally {
      await reader.cancel().catch(() => undefined);
      reader.releaseLock();
    }
  }

  private entetes(token: string) {
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }
}
