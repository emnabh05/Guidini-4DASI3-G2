import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Notification, NotificationsService } from './notifications.service';

@Component({
  selector: 'app-notifications-professionnelles',
  imports: [RouterLink],
  template: `
    <section aria-label="Notifications">
      @if (!etat.connecte()) {
        <p><a routerLink="/login">Connectez-vous</a> pour consulter vos notifications.</p>
      } @else {
        @if (etat.erreur()) { <p role="alert">{{ etat.erreur() }}</p> }
        @if (etat.nonLues()) {
          <button type="button" (click)="etat.lire()">Tout marquer comme lu</button>
        }
        @for (n of etat.liste(); track n.id) {
          <article [class.non-lue]="!n.lueLe">
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">
              <path [attr.d]="icone(n)" />
            </svg>
            <div>
              <strong>{{ n.titre }}</strong>
              <p>{{ n.message }}</p>
              <time [attr.datetime]="n.creeLe">{{ dateRelative(n.creeLe) }}</time>
              @if (!n.lueLe) {
                <span class="statut">Non lue</span>
                <button type="button" (click)="etat.lire(n.id)">Marquer comme lue</button>
              } @else { <span class="statut">Lue</span> }
            </div>
          </article>
        } @empty {
          @if (!etat.erreur()) { <p>Aucune notification.</p> }
        }
        @if (etat.page() || etat.liste().length === 50) {
          <nav aria-label="Pages de notifications">
            <button type="button" [disabled]="etat.page() === 0" (click)="etat.afficherPage(etat.page() - 1)">Précédent</button>
            <button type="button" [disabled]="etat.liste().length < 50" (click)="etat.afficherPage(etat.page() + 1)">Suivant</button>
          </nav>
        }
      }
    </section>
  `,
  styles: `
    section { display: grid; gap: .5rem; }
    article { display: flex; gap: .75rem; padding: .75rem; border: 1px solid #e2e8f0; border-radius: 10px; }
    article.non-lue { background: #eef5ff; border-color: #b6cef1; }
    svg { flex: none; margin-top: 2px; }
    p { margin: .2rem 0; overflow-wrap: anywhere; }
    time, .statut { font-size: .8rem; color: #475569; margin-inline-end: .5rem; }
    button { justify-self: start; cursor: pointer; border: 0; background: transparent; color: #164ca1; padding: .25rem; font: inherit; }
  `,
})
export class NotificationsProfessionnelles {
  readonly etat = inject(NotificationsService);
  private readonly relatif = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

  dateRelative(date: string) {
    const minutes = Math.min(0, Math.trunc((Date.parse(date) - Date.now()) / 60_000));
    if (minutes > -60) return this.relatif.format(minutes, 'minute');
    const heures = Math.trunc(minutes / 60);
    return heures > -24 ? this.relatif.format(heures, 'hour')
      : this.relatif.format(Math.trunc(heures / 24), 'day');
  }

  icone(notification: Notification) {
    if (notification.type.endsWith('REFUSED') || notification.type.endsWith('CANCELLED')
      || notification.type === 'PROFESSIONAL_NOT_SELECTED') return 'M6 6l12 12M6 18L18 6';
    if (notification.type.endsWith('SELECTED') || notification.type.endsWith('ACCEPTED')) return 'm5 12 4 4L19 6';
    return 'M3 5h18v14H3zM3 6l9 7 9-7';
  }
}
