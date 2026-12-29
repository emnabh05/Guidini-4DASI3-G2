import { Component, input, signal } from '@angular/core';
import type { ProfilHub } from '../api-ms4';

@Component({
  selector: 'app-portrait-professionnel',
  template: `
    @let p = profil();
    @if (p.photo && p.photo !== indisponible()) {
      <img [src]="p.photo" [alt]="p.prenom + ' ' + p.nom" (error)="indisponible.set(p.photo)" />
    } @else {
      <span [attr.aria-label]="p.prenom + ' ' + p.nom">{{ p.prenom.slice(0,1) }}{{ p.nom.slice(0,1) }}</span>
    }
  `,
  styles: `
    :host { display: inline-grid; place-items: center; flex: none; width: 44px; aspect-ratio: 1;
      border-radius: 50%; overflow: hidden; background: var(--accent, #1556b6); color: white;
      font-weight: 700; text-transform: uppercase; vertical-align: middle; }
    img { width: 100%; height: 100%; min-height: 0; object-fit: cover; }
  `,
})
export class PortraitProfessionnel {
  readonly profil = input.required<ProfilHub>();
  readonly indisponible = signal<string | null | undefined>(null);
}
