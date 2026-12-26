import { Component, DestroyRef, ElementRef, ViewEncapsulation, afterNextRender, effect, inject, input, output, signal, viewChild } from '@angular/core';
import type * as Leaflet from 'leaflet';
import { chargerStyle } from '../../carte/carte-lieux';
import { planPale } from '../../carte/fonds';
import { Echelle, peindre } from './couches-meteo';
import { CarteMeteo, MeteoLieu } from './meteo.service';

/** Carte de la Tunisie colorée selon la couche et l'heure choisies, avec un repère par ville. */
@Component({
  selector: 'app-carte-meteo',
  template: `<div #cadre class="cadre-meteo"></div>`,
  encapsulation: ViewEncapsulation.None,
  styles: `
    app-carte-meteo, app-carte-meteo .cadre-meteo { display: block; height: 100%; }
    app-carte-meteo .cadre-meteo { background: #e8eef0; isolation: isolate; }
    app-carte-meteo .couche-meteo { image-rendering: auto; }
    app-carte-meteo .ville { display: flex; align-items: center; gap: 4px; width: max-content; padding: 2px 8px 2px 3px; border-radius: 14px;
      background: #fff; box-shadow: 0 1px 5px rgb(0 0 0 / .3); color: #262b33; font: 500 11.5px Poppins, sans-serif; text-transform: capitalize; transform: translate(-10px, -50%);
      &::before { content: ''; width: 9px; height: 9px; margin: 2px; border: 3px solid #e4572e; border-radius: 50%; box-sizing: content-box; width: 5px; height: 5px; }
      &.on { background: #e4572e; color: #fff; &::before { border-color: #fff; } } }
  `,
})
export class CarteMeteoVue {
  readonly carte = input<CarteMeteo | null>(null);
  readonly echelle = input.required<Echelle>();
  readonly heure = input(0);
  readonly lieux = input<MeteoLieu[]>([]);
  readonly choisi = input<MeteoLieu>();
  readonly choisir = output<MeteoLieu>();

  private readonly cadre = viewChild.required<ElementRef<HTMLElement>>('cadre');
  private readonly pret = signal<{ L: typeof Leaflet; vue: Leaflet.Map; villes: Leaflet.LayerGroup } | null>(null);
  private couche?: Leaflet.ImageOverlay;
  private detruit = false;

  constructor() {
    afterNextRender(() => void this.creer());
    inject(DestroyRef).onDestroy(() => { this.detruit = true; this.pret()?.vue.remove(); });
    effect(() => {
      const [pret, carte] = [this.pret(), this.carte()];
      if (!pret || !carte?.heures.length) return;
      const image = peindre(carte, this.echelle(), this.heure());
      const coins: Leaflet.LatLngBoundsExpression = [[carte.latitudes[0], carte.longitudes[0]], [carte.latitudes.at(-1)!, carte.longitudes.at(-1)!]];
      if (this.couche) this.couche.setUrl(image);
      else if (image) this.couche = pret.L.imageOverlay(image, coins, { className: 'couche-meteo', interactive: false }).addTo(pret.vue);
    });
    effect(() => {
      const pret = this.pret();
      if (!pret) return;
      pret.villes.clearLayers();
      for (const lieu of this.lieux()) {
        const etiquette = document.createElement('span');
        etiquette.className = lieu === this.choisi() ? 'ville on' : 'ville';
        etiquette.textContent = `${lieu.lieu} ${Math.round(lieu.heures[this.heure()]?.temperature ?? lieu.temperature)}°`;
        pret.L.marker([lieu.latitude, lieu.longitude], { icon: pret.L.divIcon({ className: '', html: etiquette, iconSize: [0, 0] }), title: lieu.lieu,
          zIndexOffset: lieu === this.choisi() ? 1000 : 0 }).on('click', () => this.choisir.emit(lieu)).addTo(pret.villes);
      }
    });
  }

  private async creer() {
    try {
      chargerStyle();
      const module = await import('leaflet');
      const L = ((module as { default?: typeof Leaflet }).default ?? module) as typeof Leaflet;
      if (this.detruit) return;
      const vue = L.map(this.cadre().nativeElement, { scrollWheelZoom: false, zoomControl: false, minZoom: 6, maxZoom: 9,
        maxBounds: [[29, 0], [40, 20]], maxBoundsViscosity: 1 }).setView([34.3, 10], 6);
      L.control.zoom({ position: 'topleft', zoomInTitle: 'Zoomer', zoomOutTitle: 'Dézoomer' }).addTo(vue);
      planPale(L).addTo(vue);
      this.pret.set({ L, vue, villes: L.layerGroup().addTo(vue) });
    } catch { /* sans carte, la fiche et les prévisions restent lisibles */ }
  }
}
