import { Component, inject, model, signal } from '@angular/core';
import { CatalogueStore } from '../catalogue.store';
import { reduireImage } from '../produit-form/reduire-image';

/** Une photo : glisser-déposer, choix d'un fichier, aperçu et suppression. */
@Component({
  selector: 'app-photo-champ',
  template: `
    @if (url()) {
      <div class="apercu">
        <img [src]="url()" alt="Photo choisie" />
        <button type="button" class="btn sm danger" (click)="url.set('')">Supprimer la photo</button>
      </div>
    } @else {
      <div class="depot" [class.survol]="survol()" (dragover)="$event.preventDefault(); survol.set(true)" (dragleave)="survol.set(false)" (drop)="deposer($event)">
        <span>Glissez la photo ici, ou</span>
        <button type="button" class="btn" [disabled]="envoi()" (click)="champ.click()">{{ envoi() ? 'Envoi en cours…' : 'Télécharger une photo' }}</button>
        <small>JPG, PNG, WebP, GIF, BMP ou AVIF. Les grandes photos sont réduites automatiquement.</small>
      </div>
    }
    <input #champ type="file" accept="image/*,.jpg,.jpeg,.jfif,.png,.webp,.gif,.bmp,.avif" hidden (change)="importer(champ.files?.[0]); champ.value = ''" />
    @if (erreur(); as message) { <p role="alert">{{ message }}</p> }
  `,
  styles: `
    .depot { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 26px 18px; border: 1.5px dashed #c9d6ee; border-radius: 12px; background: #fafbfe; text-align: center; }
    .depot.survol { border-color: var(--orange); background: #fff6ef; }
    small { font-size: 12px; opacity: .75; }
    .apercu { display: flex; align-items: flex-end; flex-wrap: wrap; gap: 12px; }
    img { width: 260px; max-width: 100%; aspect-ratio: 16 / 10; object-fit: cover; border-radius: 12px; }
    p { margin-top: 8px; font-size: 13px; color: #d93025; }
  `,
})
export class PhotoChamp {
  readonly url = model<string | undefined>('');
  private readonly store = inject(CatalogueStore);
  readonly envoi = signal(false);
  readonly survol = signal(false);
  readonly erreur = signal<string | null>(null);

  deposer(e: DragEvent) {
    e.preventDefault();
    this.survol.set(false);
    void this.importer(e.dataTransfer?.files[0]);
  }

  async importer(fichier: File | undefined) {
    if (!fichier || this.envoi()) return;
    this.erreur.set(null);
    this.envoi.set(true);
    try {
      this.url.set(await this.store.envoyerImage(await reduireImage(fichier)));
    } catch (e) {
      const err = e as { status?: number; message?: string; error?: { detail?: string } };
      this.erreur.set(err.status === undefined ? (err.message ?? 'Envoi impossible.')
        : (err.error?.detail ?? `Envoi impossible (${err.status}). Vérifiez que MS2 est démarré et à jour.`));
    } finally {
      this.envoi.set(false);
    }
  }
}
