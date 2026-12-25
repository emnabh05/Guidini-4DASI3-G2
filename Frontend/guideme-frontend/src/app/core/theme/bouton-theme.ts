import { Component, inject } from '@angular/core';
import { Theme } from './theme';

/** Bouton flottant lune / soleil, présent sur toutes les pages. */
@Component({
  selector: 'app-bouton-theme',
  template: `
    <button type="button" (click)="theme.basculer()" [attr.aria-pressed]="theme.sombre()"
      [attr.aria-label]="theme.sombre() ? 'Activer le mode clair' : 'Activer le mode sombre'" [title]="theme.sombre() ? 'Mode clair' : 'Mode sombre'">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        @if (theme.sombre()) {
          <circle cx="12" cy="12" r="4.5" /><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        } @else {
          <path d="M21 14.5A8.5 8.5 0 019.5 3a9 9 0 1011.5 11.5z" />
        }
      </svg>
    </button>`,
  styles: `
    button { position: fixed; right: 18px; bottom: 18px; z-index: 1000; display: grid; place-items: center; width: 44px; height: 44px;
      border: 1px solid #dbe3f1; border-radius: 50%; background: #fff; color: #0b2a6f; box-shadow: 0 6px 18px rgba(11, 42, 111, .18); cursor: pointer; }
    svg { width: 21px; height: 21px; fill: none; stroke: currentColor; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
  `,
})
export class BoutonTheme {
  readonly theme = inject(Theme);
}
