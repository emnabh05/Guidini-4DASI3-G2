import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, signal, viewChild, ViewEncapsulation } from '@angular/core';
import type * as Leaflet from 'leaflet';
import { PointZone } from '../admin/catalogue.model';
import { couleurZone, enZones } from './zones';

export interface PointCarte {
  latitude: number;
  longitude: number;
  titre: string;
  sousTitre?: string;
  /** Numéro affiché sur le marqueur (par défaut : son rang). */
  numero?: number;
  /** Tracé SVG 24 × 24 : le marqueur devient un rond avec cette icône, et son numéro en pastille. */
  icone?: string;
  /** Couleur du marqueur, et du trait qui y mène (par défaut : celles de Guidini). */
  couleur?: string;
}

export interface Position {
  latitude: number;
  longitude: number;
}

/** Centre de la Tunisie, affiché tant qu'aucun point n'est placé. */
const TUNISIE: [number, number] = [34.2, 9.6];

/** Lien Google Maps qui calcule l'itinéraire jusqu'au point. */
export const lienItineraire = (p: Position) => `https://www.google.com/maps/dir/?api=1&destination=${p.latitude},${p.longitude}`;

/**
 * Carte OpenStreetMap avec des marqueurs numérotés. En mode `modifiable`, un clic émet la position choisie.
 * Leaflet n'est téléchargé qu'à la première carte affichée.
 */
@Component({
  selector: 'app-carte-lieux',
  template: `
    <div #cadre class="carte-zone" [class.modifiable]="modifiable()"></div>
    @if (panne()) { <p role="alert">La carte n’a pas pu être chargée. Vérifiez votre connexion puis rechargez la page.</p> }
  `,
  styles: `
    app-carte-lieux { display: block; }
    app-carte-lieux .carte-zone { height: 360px; border-radius: 16px; overflow: hidden; background: #e8eef0; position: relative; z-index: 0; isolation: isolate; }
    app-carte-lieux .carte-zone.modifiable { cursor: crosshair; }
    app-carte-lieux .repere { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg);
      background: #f26a1b; border: 2px solid #fff; box-shadow: 0 3px 10px rgba(0,0,0,.35); color: #fff; font-weight: 700; font-size: 13px; }
    app-carte-lieux .repere span { transform: rotate(45deg); }
    app-carte-lieux .rond { position: relative; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: #f26a1b; border: 2px solid #fff; box-shadow: 0 2px 8px rgba(0,0,0,.35); color: #f26a1b; }
    app-carte-lieux .rond svg { width: 18px; height: 18px; fill: none; stroke: #fff; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    app-carte-lieux .rond span { position: absolute; top: -8px; right: -9px; min-width: 18px; padding: 0 4px; border-radius: 9px; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.25); font-size: 10.5px; font-weight: 700; line-height: 17px; text-align: center; }
  `,
  encapsulation: ViewEncapsulation.None,
})
export class CarteLieux {
  readonly points = input<PointCarte[]>([]);
  readonly relier = input(false);
  readonly modifiable = input(false);
  /** Rang du point sur lequel zoomer ; null : tous les points. */
  readonly centre = input<number | null>(null);
  /** Coins des zones à colorer (prise en charge en vert, exclusion en rouge). */
  readonly zone = input<PointZone[]>([]);
  /** Position à montrer, par exemple après une recherche d'adresse. */
  readonly montrer = input<Position | null>(null);
  readonly choisir = output<Position>();
  readonly panne = signal(false);

  private readonly cadre = viewChild.required<ElementRef<HTMLElement>>('cadre');
  private readonly pret = signal<{ L: typeof Leaflet; carte: Leaflet.Map; calque: Leaflet.LayerGroup } | null>(null);
  private detruit = false;
  private cadrage = '';

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => void this.creer());
    destroy.onDestroy(() => {
      this.detruit = true;
      this.pret()?.carte.remove();
    });
    effect(() => this.dessiner(this.points(), this.relier(), this.zone()));
    effect(() => this.centrer(this.centre()));
    effect(() => {
      const p = this.montrer();
      if (p) this.pret()?.carte.setView([p.latitude, p.longitude], 14);
    });
  }

  private async creer() {
    try {
      chargerStyle();
      const module = await import('leaflet');
      const L = ((module as { default?: typeof Leaflet }).default ?? module) as typeof Leaflet;
      if (this.detruit) return;
      const cadre = this.cadre().nativeElement, grande = cadre.clientHeight > 500; // plein écran
      const carte = L.map(cadre, { scrollWheelZoom: grande }).setView(TUNISIE, grande ? 7 : 6);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(carte);
      carte.on('click', (e: Leaflet.LeafletMouseEvent) => {
        if (!this.modifiable()) return;
        this.cadrage ||= 'clic'; // la carte ne bouge pas sous la souris pendant la saisie
        const { lat, lng } = e.latlng.wrap();
        this.choisir.emit({ latitude: arrondi(lat), longitude: arrondi(lng) });
      });
      this.pret.set({ L, carte, calque: L.layerGroup().addTo(carte) });
    } catch {
      this.panne.set(true);
    }
  }

  private marqueurs: Leaflet.Marker[] = [];
  private zoome = false;

  private centrer(rang: number | null) {
    const pret = this.pret();
    if (!pret) return;
    const marqueur = rang === null ? undefined : this.marqueurs[rang];
    if (marqueur) {
      pret.carte.setView(marqueur.getLatLng(), 13);
      marqueur.openPopup();
    } else if (this.zoome) {
      pret.carte.closePopup();
      pret.carte.fitBounds(pret.L.latLngBounds(this.marqueurs.map((m) => m.getLatLng())), { padding: [50, 50], maxZoom: 15 });
    }
    this.zoome = !!marqueur;
  }

  private dessiner(points: PointCarte[], relier: boolean, zone: PointZone[]) {
    const pret = this.pret();
    if (!pret) return;
    const { L, carte, calque } = pret;
    calque.clearLayers();
    this.marqueurs = [];
    const positions = points.map((p) => [p.latitude, p.longitude] as [number, number]);
    const coins = zone.map((z) => [z.latitude, z.longitude] as [number, number]);
    for (const z of enZones(zone)) L.polygon(z.coins, { color: couleurZone(z.exclusion), weight: 2, fillOpacity: .18, interactive: false }).addTo(calque);
    if (relier) {
      positions.slice(1).forEach((position, i) =>
        L.polyline([positions[i], position], { color: points[i + 1].couleur ?? '#213b30', weight: 5, dashArray: '0.1 9', lineCap: 'round' }).addTo(calque));
    }
    points.forEach((p, i) => {
      const couleur = /^#[0-9a-f]{6}$/i.test(p.couleur ?? '') ? p.couleur! : '#f26a1b', numero = Number(p.numero ?? i + 1);
      // Plusieurs étapes au même endroit : les ronds se suivent en diagonale, chaque numéro reste visible.
      const deja = points.slice(0, i).filter((x) => x.latitude === p.latitude && x.longitude === p.longitude).length;
      const icone = p.icone && /^[\d\s.,a-z-]+$/i.test(p.icone) ? L.divIcon({ className: '', html: `<div class="rond" style="background:${couleur};color:${couleur}"><svg viewBox="0 0 24 24"><path d="${p.icone}"/></svg><span>${numero}</span></div>`, iconSize: [34, 34], iconAnchor: [17 + deja * 17, 17 - deja * 12], popupAnchor: [-deja * 17, deja * 12 - 16] })
        : L.divIcon({ className: '', html: `<div class="repere" style="background:${couleur}"><span>${numero}</span></div>`, iconSize: [30, 30], iconAnchor: [15, 36], popupAnchor: [0, -34] });
      this.marqueurs.push(L.marker(positions[i], { icon: icone, title: p.titre }).bindPopup(bulle(p)).addTo(calque));
    });
    // Recadre seulement quand les points changent ; en saisie, le zoom choisi est conservé après le premier point.
    const tout = [...positions, ...coins];
    const cadrage = JSON.stringify(tout);
    if (cadrage === this.cadrage || !tout.length || (this.modifiable() && this.cadrage)) return;
    this.cadrage = cadrage;
    carte.fitBounds(L.latLngBounds(tout), { padding: [50, 50], maxZoom: 15 });
  }
}

/** Contenu construit en texte : les titres saisis par les utilisateurs ne sont jamais interprétés en HTML. */
function bulle(p: PointCarte) {
  const boite = document.createElement('div');
  const titre = document.createElement('strong');
  titre.textContent = p.titre;
  boite.append(titre);
  if (p.sousTitre) {
    const sous = document.createElement('div');
    sous.textContent = p.sousTitre;
    boite.append(sous);
  }
  const lien = document.createElement('a');
  lien.href = lienItineraire(p);
  lien.target = '_blank';
  lien.rel = 'noopener';
  lien.textContent = 'Itinéraire ↗';
  boite.append(lien);
  return boite;
}

const arrondi = (v: number) => Math.round(v * 1e6) / 1e6;

/** La feuille de style de Leaflet est copiée dans /leaflet (voir angular.json). */
export function chargerStyle() {
  if (document.getElementById('leaflet-css')) return;
  const lien = document.createElement('link');
  lien.id = 'leaflet-css';
  lien.rel = 'stylesheet';
  lien.href = 'leaflet/leaflet.css';
  document.head.append(lien);
}
