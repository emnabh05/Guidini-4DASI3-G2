import { Component, input, resource, signal } from '@angular/core';

/** Bouton qui affiche un QR code : on le scanne et la carte s'ouvre sur le téléphone. */
@Component({
  selector: 'app-qr-carte',
  template: `
    <button type="button" [attr.aria-expanded]="ouvert()" (click)="ouvert.set(!ouvert())">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2.5v2.5H14zM20 14v3M17.5 20H20M14 20h.5" /></svg>
      {{ ouvert() ? 'Fermer le QR code' : 'Ouvrir sur mon téléphone' }}
    </button>
    @if (ouvert()) {
      <div class="qr">
        @if (image.hasValue()) { <img [src]="image.value()" width="150" height="150" alt="QR code qui ouvre la carte dans Google Maps" /> }
        <div>
          @if (image.error()) { <p role="alert">Le QR code n’a pas pu être créé. Utilisez le lien ci-dessous.</p> }
          @else {
            <p class="fort">Scannez avec votre téléphone</p>
            <p>Ouvrez l’appareil photo, visez le code, puis touchez le lien : {{ texte() }} s’ouvre dans Google Maps.</p>
          }
          <a [href]="lien()" target="_blank" rel="noopener">Déjà sur téléphone ? Ouvrir la carte ↗</a>
        </div>
      </div>
    }
  `,
  styles: `
    :host { display: block; margin-top: 12px; }
    button { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border: 1px solid var(--trait, #e6e1da); border-radius: 10px; background: none; color: inherit; font: inherit; font-size: 13px; cursor: pointer; }
    button:hover { border-color: #f26a1b; }
    svg { width: 18px; height: 18px; fill: none; stroke: #f26a1b; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .qr { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; margin-top: 12px; padding: 14px; border: 1px solid var(--trait, #e6e1da); border-radius: 12px; font-size: 13px; line-height: 1.6; }
    .qr > div { flex: 1 1 160px; }
    /* Fond blanc même en mode sombre : sinon le téléphone ne lit pas le code. */
    img { border-radius: 8px; background: #fff; }
    p { margin: 0 0 6px; }
    .fort { font-weight: 600; }
    a { color: #c8500c; }
  `,
})
export class QrCarte {
  readonly lien = input.required<string>();
  /** Ce qui s'ouvre : « le trajet », « le lieu de rendez-vous »… */
  readonly texte = input('la carte');
  readonly ouvert = signal(false);

  /** La bibliothèque n'est téléchargée qu'à la première ouverture. */
  readonly image = resource({
    params: () => (this.ouvert() ? this.lien() : undefined),
    loader: async ({ params }) => {
      const module = await import('qrcode');
      return (module.default ?? module).toDataURL(params, { width: 450, margin: 2, errorCorrectionLevel: 'M' });
    },
  });
}
