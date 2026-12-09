import { Component, inject } from '@angular/core';
import { NotificationsService } from './notifications.service';

@Component({
  selector: 'app-cloche-notifications',
  template: `
    @if (etat.connecte()) {
      <button type="button" [attr.aria-label]="'Notifications non lues : ' + etat.nonLues()"
              [attr.aria-expanded]="etat.panneau()" (click)="ouvrir()">
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" /></svg>
        @if (etat.nonLues()) { <span aria-hidden="true">{{ etat.nonLues() }}</span> }
      </button>
    }
  `,
  styles: `
    button { position: relative; display: inline-grid; place-items: center; border: 0; background: none;
      color: inherit; min-width: 34px; min-height: 34px; cursor: pointer; }
    svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.8; }
    span { position: absolute; inset-block-start: 0; inset-inline-end: -4px; min-width: 18px;
      padding-inline: 3px; border-radius: 12px; background: #c9233d; color: white;
      font: 700 .7rem/18px system-ui; text-align: center; }
  `,
})
export class ClocheNotifications {
  readonly etat = inject(NotificationsService);
  ouvrir() {
    this.etat.toast.set(null);
    this.etat.panneau.update((ouvert) => !ouvert);
  }
}
