import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, signal, viewChild, ViewEncapsulation } from '@angular/core';
import type * as Leaflet from 'leaflet';

export interface PointCarte {
  latitude: number;
  longitude: number;
  titre: string;
  sousTitre?: string;
  /** Numéro affiché sur le marqueur (par défaut : son rang). */
  numero?: number;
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
    <div #zone class="carte-zone" [class.modifiable]="modifiable()"></div>
    @if (panne()) { <p role="alert">La carte n’a pas pu être chargée. Vérifiez votre connexion puis rechargez la page.</p> }
  `,
  styles: `
    app-carte-lieux { display: block; }
    app-carte-lieux .carte-zone { height: 360px; border-radius: 16px; overflow: hidden; background: #e8eef0; position: relative; z-index: 0; isolation: isolate; }
    app-carte-lieux .carte-zone.modifiable { cursor: crosshair; }
    app-carte-lieux .repere { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg);
      background: #f26a1b; border: 2px solid #fff; box-shadow: 0 3px 10px rgba(0,0,0,.35); color: #fff; font-weight: 700; font-size: 13px; }
    app-carte-lieux .repere span { transform: rotate(45deg); }
  `,
  encapsulation: ViewEncapsulation.None,
})
export class CarteLieux {
  readonly points = input<PointCarte[]>([]);
  readonly relier = input(false);
  readonly modifiable = input(false);
  /** Rang du point sur lequel zoomer ; null : tous les points. */
  readonly centre = input<number | null>(null);
  readonly choisir = output<Position>();
  readonly panne = signal(false);

  private readonly zone = viewChild.required<ElementRef<HTMLElement>>('zone');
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
    effect(() => this.dessiner(this.points(), this.relier()));
    effect(() => this.centrer(this.centre()));
  }

  private async creer() {
    try {
      chargerStyle();
      const module = await import('leaflet');
      const L = ((module as { default?: typeof Leaflet }).default ?? module) as typeof Leaflet;
      if (this.detruit) return;
      const carte = L.map(this.zone().nativeElement, { scrollWheelZoom: false }).setView(TUNISIE, 6);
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

  private dessiner(points: PointCarte[], relier: boolean) {
    const pret = this.pret();
    if (!pret) return;
    const { L, carte, calque } = pret;
    calque.clearLayers();
    this.marqueurs = [];
    const positions = points.map((p) => [p.latitude, p.longitude] as [number, number]);
    if (relier && positions.length > 1) L.polyline(positions, { color: '#213b30', weight: 3, dashArray: '8 8' }).addTo(calque);
    points.forEach((p, i) => {
      const icone = L.divIcon({ className: '', html: `<div class="repere"><span>${Number(p.numero ?? i + 1)}</span></div>`, iconSize: [30, 30], iconAnchor: [15, 36], popupAnchor: [0, -34] });
      this.marqueurs.push(L.marker(positions[i], { icon: icone, title: p.titre }).bindPopup(bulle(p)).addTo(calque));
    });
    // Recadre seulement quand les points changent ; en saisie, le zoom choisi est conservé après le premier point.
    const cadrage = JSON.stringify(positions);
    if (cadrage === this.cadrage || !positions.length || (this.modifiable() && this.cadrage)) return;
    this.cadrage = cadrage;
    carte.fitBounds(L.latLngBounds(positions), { padding: [50, 50], maxZoom: 15 });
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
function chargerStyle() {
  if (document.getElementById('leaflet-css')) return;
  const lien = document.createElement('link');
  lien.id = 'leaflet-css';
  lien.rel = 'stylesheet';
  lien.href = 'leaflet/leaflet.css';
  document.head.append(lien);
}
