import { Component, inject } from '@angular/core';
import { NotificationsProfessionnelles } from './notifications-professionnelles';
import { NotificationsService } from './notifications.service';

@Component({
  selector: 'app-notifications-overlay',
  imports: [NotificationsProfessionnelles],
  template: `
    @if (etat.panneau()) {
      <aside id="panneau-notifications" aria-label="Panneau de notifications" class="panneau"
             (keydown.escape)="etat.panneau.set(false)">
        <header>
          <h2>Notifications</h2>
          <button type="button" aria-label="Fermer le panneau" (click)="etat.panneau.set(false)">×</button>
        </header>
        <app-notifications-professionnelles />
      </aside>
    }
    @if (etat.toast(); as toast) {
      <aside class="toast">
        <header>
          <strong role="status">{{ toast.titre }}</strong>
          <button type="button" aria-label="Fermer l’alerte" (click)="etat.toast.set(null)">×</button>
        </header>
        <p>{{ toast.message }}</p>
        <button type="button" (click)="voir()">Voir les notifications</button>
      </aside>
    }
  `,
  styles: `
    aside { position: fixed; inset-block-start: 5.25rem; inset-inline-end: 1rem; z-index: 1000;
      width: min(25rem, calc(100vw - 2rem)); max-height: calc(100dvh - 6rem); overflow: auto;
      background: white; color: #14264a; border: 1px solid #e2e8f0; border-radius: 14px;
      box-shadow: 0 12px 32px #152f5529; box-sizing: border-box; padding: 1rem; }
    header { display: flex; align-items: center; justify-content: space-between; gap: .75rem; }
    h2, p { margin: 0 0 .6rem; }
    button { border: 0; background: transparent; color: #164ca1; font: inherit; cursor: pointer; padding: .25rem; }
    .toast { z-index: 1001; animation: apparition .18s ease-out; border-inline-start: 4px solid #f26a1b; }
    @keyframes apparition { from { opacity: 0; transform: translateY(-.4rem); } }
    @media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
  `,
})
export class NotificationsOverlay {
  readonly etat = inject(NotificationsService);
  voir() {
    this.etat.toast.set(null);
    if (this.etat.page()) this.etat.afficherPage(0);
    this.etat.panneau.set(true);
  }
}
