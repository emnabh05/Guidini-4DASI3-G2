import { Component, computed, inject, input } from '@angular/core';
import { IconeMeteo } from './icone-meteo';
import { MeteoService } from './meteo.service';

/** Température actuelle à côté du nom de la destination, sur les cartes du catalogue. */
@Component({
  selector: 'app-meteo-badge',
  imports: [IconeMeteo],
  template: `@if (meteo(); as m) { <span [title]="m.description"> · <app-icone-meteo [code]="m.icone" /> {{ m.temperature }}°<span class="sr">, {{ m.description }}</span></span> }`,
  styles: `span { white-space: nowrap; } app-icone-meteo { font-size: 1.25em; vertical-align: -.22em; }
    .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }`,
})
export class MeteoBadge {
  private readonly service = inject(MeteoService);
  readonly lieu = input.required<string>();
  readonly meteo = computed(() => this.service.destination(this.lieu()));
  constructor() { this.service.chargerDestinations(); }
}
