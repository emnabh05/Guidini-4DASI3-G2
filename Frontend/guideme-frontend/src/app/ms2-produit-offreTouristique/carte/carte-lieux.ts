import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, signal, viewChild, ViewEncapsulation } from '@angular/core';
import type * as Leaflet from 'leaflet';
import { PointZone } from '../admin/catalogue.model';
import { Fond, chercherRoute, planClair, planPrecis, satellite } from './fonds';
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
  /** Position trouvée d'après un nom de ville : le lieu est entouré et la carte reste plus éloignée. */
  approche?: boolean;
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
 * Carte (plan clair ou satellite) avec des marqueurs numérotés. En mode `modifiable`, un clic émet la position choisie.
 * Leaflet n'est téléchargé qu'à la première carte affichée.
 */
@Component({
  selector: 'app-carte-lieux',
  template: `
    <div #cadre class="carte-zone" [class.modifiable]="modifiable()"></div>
    @if (pret() && !modifiable()) {
      <div class="fonds" role="group" aria-label="Fond de carte">
        <button type="button" [attr.aria-pressed]="fond() === 'plan'" (click)="fond.set('plan')">Plan</button>
        <button type="button" [attr.aria-pressed]="fond() === 'satellite'" (click)="fond.set('satellite')">Satellite</button>
      </div>
    }
    @if (panne()) { <p role="alert">La carte n’a pas pu être chargée. Vérifiez votre connexion puis rechargez la page.</p> }
  `,
  styles: `
    app-carte-lieux { display: block; position: relative; }
    app-carte-lieux .carte-zone { height: 360px; border-radius: 16px; overflow: hidden; background: #e8eef0; position: relative; z-index: 0; isolation: isolate; }
    app-carte-lieux .carte-zone.modifiable { cursor: crosshair; }
    app-carte-lieux .repere { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 50% 50% 50% 0; transform: rotate(-45deg);
      background: #f26a1b; border: 2px solid #fff; box-shadow: 0 3px 10px rgba(0,0,0,.35); color: #fff; font-weight: 700; font-size: 13px; }
    app-carte-lieux .repere span { transform: rotate(45deg); }
    app-carte-lieux .repere i { width: 10px; height: 10px; border-radius: 50%; background: #fff; }
    app-carte-lieux .fonds { position: absolute; z-index: 1; top: 12px; right: 12px; display: flex; padding: 3px; border-radius: 12px; background: #fff; box-shadow: 0 2px 10px rgba(30,40,60,.18); }
    app-carte-lieux .fonds button { padding: 6px 12px; border: 0; border-radius: 9px; background: none; color: #4b5563; font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer; }
    app-carte-lieux .fonds button[aria-pressed=true] { background: #f26a1b; color: #fff; }
    app-carte-lieux .leaflet-container { font-family: inherit; }
    app-carte-lieux .leaflet-bar { border: 0; border-radius: 12px; overflow: hidden; box-shadow: 0 2px 10px rgba(30,40,60,.18); }
    app-carte-lieux .leaflet-bar a { width: 34px; height: 34px; line-height: 34px; color: #1f2937; }
    app-carte-lieux .leaflet-tooltip.nom { padding: 4px 10px; border: 0; border-radius: 9px; box-shadow: 0 2px 8px rgba(30,40,60,.22); color: #1f2937; font-size: 12.5px; font-weight: 600; }
    app-carte-lieux .leaflet-tooltip.nom::before { display: none; }
    app-carte-lieux .leaflet-popup-content-wrapper { border-radius: 14px; box-shadow: 0 6px 22px rgba(30,40,60,.2); }
    app-carte-lieux .leaflet-popup-content { margin: 12px 16px; font-family: inherit; font-size: 13px; line-height: 1.6; }
    app-carte-lieux .leaflet-popup-content a { color: #c8500c; font-weight: 600; }
    app-carte-lieux .rond { position: relative; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: #f26a1b; border: 2px solid #fff; box-shadow: 0 2px 8px rgba(0,0,0,.35); color: #f26a1b; }
    app-carte-lieux .rond svg { width: 18px; height: 18px; fill: none; stroke: #fff; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; }
    app-carte-lieux .rond span { position: absolute; top: -8px; right: -9px; min-width: 18px; padding: 0 4px; border-radius: 9px; background: #fff; box-shadow: 0 1px 3px rgba(0,0,0,.25); font-size: 10.5px; font-weight: 700; line-height: 17px; text-align: center; }
  `,
  encapsulation: ViewEncapsulation.None,
})
export class CarteLieux {
  readonly points = input<PointCarte[]>([]);
  readonly relier = input(false);
  /** Remplace la ligne pointillée par la vraie route, si elle est trouvée. */
  readonly route = input(false);
  /** Affiche en permanence le nom des points. */
  readonly noms = input(false);
  /** Limite du zoom au cadrage initial ; les boutons restent libres de zoomer davantage. */
  readonly zoomInitial = input<number | null>(null);
  readonly modifiable = input(false);
  /** Rang du point sur lequel zoomer ; null : tous les points. */
  readonly centre = input<number | null>(null);
  /** Coins des zones à colorer (prise en charge en vert, exclusion en rouge). */
  readonly zone = input<PointZone[]>([]);
  /** Position à montrer, par exemple après une recherche d'adresse. */
  readonly montrer = input<Position | null>(null);
  readonly choisir = output<Position>();
  readonly routeTrouvee = output<boolean>();
  readonly fond = signal<Fond>('plan');
  readonly panne = signal(false);

  private readonly cadre = viewChild.required<ElementRef<HTMLElement>>('cadre');
  protected readonly pret = signal<{ L: typeof Leaflet; carte: Leaflet.Map; calque: Leaflet.LayerGroup } | null>(null);
  private detruit = false;
  private cadrage = '';

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => void this.creer());
    destroy.onDestroy(() => {
      this.detruit = true;
      this.pret()?.carte.remove();
    });
    effect(() => this.dessiner(this.points(), this.relier(), this.zone(), this.route(), this.noms()));
    effect((nettoyer) => {
      const pret = this.pret();
      if (!pret) return;
      const fond = (this.modifiable() ? planPrecis : this.fond() === 'satellite' ? satellite : planClair)(pret.L).addTo(pret.carte);
      nettoyer(() => fond.remove());
    });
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
      const carte = L.map(cadre, { scrollWheelZoom: grande, maxZoom: 19 }).setView(TUNISIE, grande ? 7 : 6);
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
      pret.carte.setView(marqueur.getLatLng(), this.points()[rang!]?.approche ? 11 : 13);
      marqueur.openPopup();
    } else if (this.zoome) {
      pret.carte.closePopup();
      pret.carte.fitBounds(pret.L.latLngBounds(this.marqueurs.map((m) => m.getLatLng())), { padding: [50, 50], maxZoom: 15 });
    }
    this.zoome = !!marqueur;
  }

  private dessiner(points: PointCarte[], relier: boolean, zone: PointZone[], route: boolean, noms: boolean) {
    const pret = this.pret();
    if (!pret) return;
    const { L, carte, calque } = pret;
    calque.clearLayers();
    this.marqueurs = [];
    const positions = points.map((p) => [p.latitude, p.longitude] as [number, number]);
    const coins = zone.map((z) => [z.latitude, z.longitude] as [number, number]);
    for (const z of enZones(zone)) L.polygon(z.coins, { color: couleurZone(z.exclusion), weight: 2, fillOpacity: .18, interactive: false }).addTo(calque);
    if (relier) {
      const pointilles = positions.slice(1).map((position, i) =>
        L.polyline([positions[i], position], { color: points[i + 1].couleur ?? '#213b30', weight: 5, dashArray: '0.1 9', lineCap: 'round' }).addTo(calque));
      if (route) void this.tracerRoute(positions, pointilles);
    }
    for (const p of points) {
      if (p.approche && !relier) L.circle([p.latitude, p.longitude], { radius: 4000, color: '#f26a1b', weight: 1.5, fillOpacity: .12, interactive: false }).addTo(calque);
    }
    const milieu = points.reduce((n, p) => n + p.longitude, 0) / (points.length || 1);
    points.forEach((p, i) => {
      const couleur = /^#[0-9a-f]{6}$/i.test(p.couleur ?? '') ? p.couleur! : '#f26a1b', numero = Number(p.numero ?? i + 1);
      // Plusieurs étapes au même endroit : les ronds se suivent en diagonale, chaque numéro reste visible.
      const deja = points.slice(0, i).filter((x) => x.latitude === p.latitude && x.longitude === p.longitude).length;
      const icone = p.icone && /^[\d\s.,a-z-]+$/i.test(p.icone) ? L.divIcon({ className: '', html: `<div class="rond" style="background:${couleur};color:${couleur}"><svg viewBox="0 0 24 24"><path d="${p.icone}"/></svg><span>${numero}</span></div>`, iconSize: [34, 34], iconAnchor: [17 + deja * 17, 17 - deja * 12], popupAnchor: [-deja * 17, deja * 12 - 16] })
        : L.divIcon({ className: '', html: `<div class="repere" style="background:${couleur}">${points.length > 1 || p.numero ? `<span>${numero}</span>` : '<i></i>'}</div>`, iconSize: [30, 30], iconAnchor: [15 + deja * 17, 36 - deja * 12], popupAnchor: [-deja * 17, deja * 12 - 34] });
      const marqueur = L.marker(positions[i], { icon: icone, title: p.titre }).bindPopup(bulle(p)).addTo(calque);
      if (noms) marqueur.bindTooltip(texte(p.titre), p.longitude < milieu ? { permanent: true, direction: 'left', offset: [-16, -20], className: 'nom' } : { permanent: true, direction: 'right', offset: [16, -20], className: 'nom' });
      this.marqueurs.push(marqueur);
    });
    // Recadre seulement quand les points changent ; en saisie, le zoom choisi est conservé après le premier point.
    const tout = [...positions, ...coins];
    const zoomInitial = this.zoomInitial();
    const cadrage = JSON.stringify([tout, zoomInitial]);
    if (cadrage === this.cadrage || !tout.length || (this.modifiable() && this.cadrage)) return;
    this.cadrage = cadrage;
    carte.fitBounds(L.latLngBounds(tout), { padding: [50, 50], maxZoom: zoomInitial ?? (points.some((p) => p.approche) ? 11 : 15) });
  }

  private demande = 0;

  /** Les pointillés restent si la route n'est pas trouvée, ou si les points ont changé entre-temps. */
  private async tracerRoute(positions: [number, number][], pointilles: Leaflet.Polyline[]) {
    const demande = ++this.demande;
    const trace = await chercherRoute(positions);
    const pret = this.pret();
    if (this.detruit || demande !== this.demande || !pret) return;
    this.routeTrouvee.emit(!!trace);
    if (!trace) return;
    pointilles.forEach((ligne) => ligne.remove());
    pret.L.polyline(trace, { color: '#fff', weight: 9, opacity: .95, interactive: false }).addTo(pret.calque);
    pret.L.polyline(trace, { color: '#f26a1b', weight: 5, interactive: false }).addTo(pret.calque);
  }
}

/** Nom saisi par un utilisateur : jamais interprété en HTML. */
function texte(nom: string) {
  const boite = document.createElement('span');
  boite.textContent = nom;
  return boite;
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
