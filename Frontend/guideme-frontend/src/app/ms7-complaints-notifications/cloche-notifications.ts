import { Component, inject } from '@angular/core';
import { NotificationsService } from './notifications.service';

/** Cloche de l'en-tête : badge des non lues, ouvre et ferme le panneau déroulant. */
@Component({
  selector: 'app-cloche-notifications',
  template: `
    @if (etat.connecte()) {
      <button type="button" data-cloche [class.actif]="etat.panneau()"
              [attr.aria-label]="'Notifications non lues : ' + etat.nonLues()"
              aria-controls="panneau-notifications" [attr.aria-expanded]="etat.panneau()" (click)="ouvrir()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" /></svg>
        @if (etat.nonLues()) { <span aria-hidden="true">{{ etat.nonLues() > 99 ? '99+' : etat.nonLues() }}</span> }
      </button>
    }
  `,
  styles: `
    button { position: relative; display: inline-grid; place-items: center; width: 42px; height: 42px; border: 0; border-radius: 50%;
      background: none; color: inherit; cursor: pointer; transition: background .15s, color .15s; }
    button:hover, button.actif { background: #eef3fb; color: #1d5bd8; }
    button:focus-visible { outline: 2px solid #1d5bd8; outline-offset: 2px; }
    svg { width: 24px; height: 24px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    span { position: absolute; inset-block-start: 3px; inset-inline-end: 1px; min-width: 18px; height: 18px; box-sizing: border-box;
      padding-inline: 4px; border-radius: 999px; background: linear-gradient(135deg, #ff8a3d, #f26a1b); color: #fff; border: 2px solid #fff;
      font: 700 10.5px/14px system-ui, sans-serif; text-align: center; box-shadow: 0 3px 8px rgba(242, 106, 27, .45);
      animation: pulse 2.4s ease-out infinite; }
    @keyframes pulse { 0% { box-shadow: 0 0 0 0 rgba(242, 106, 27, .5); } 70% { box-shadow: 0 0 0 8px rgba(242, 106, 27, 0); } 100% { box-shadow: 0 0 0 0 rgba(242, 106, 27, 0); } }
    @media (prefers-reduced-motion: reduce) { span { animation: none; } }
  `,
})
export class ClocheNotifications {
  readonly etat = inject(NotificationsService);
  ouvrir() {
    this.etat.toast.set(null);
    this.etat.panneau.update((ouvert) => !ouvert);
  }
}
