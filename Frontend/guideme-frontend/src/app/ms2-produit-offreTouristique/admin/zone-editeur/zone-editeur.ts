import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, signal, viewChild, ViewEncapsulation } from '@angular/core';
import type * as Leaflet from 'leaflet';
import { ArretDepart, PointZone } from '../catalogue.model';
import { NomLieu } from '../../carte/nom-lieu';
import { Position, chargerStyle } from '../../carte/carte-lieux';
import { RechercheLieu } from '../../carte/recherche-lieu';
import { Zone, couleurZone, enPoints, enZones } from '../../carte/zones';

/** Arrêt choisi : une zone et son centre, ou un simple point. */
export type LieuDessine = Position & { nom: string; coins?: [number, number][] };

/** Centre du rectangle qui entoure les coins. */
function centre(coins: [number, number][]): [number, number] {
  const milieu = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  return [milieu(coins.map((c) => c[0])), milieu(coins.map((c) => c[1]))];
}

const COINS_MAX = 100, ZONES_MAX = 10;

/**
 * Plein écran : dessin des zones où le prestataire vient chercher ses clients, et de celles où il ne va pas.
 * Avec `arret`, le même écran sert à choisir un seul arrêt : une zone, ou un point d'un simple clic.
 */
@Component({
  selector: 'app-zone-editeur',
  imports: [RechercheLieu],
  template: `
    <dialog #boite class="zone-ed" aria-labelledby="zone-titre" (cancel)="$event.preventDefault(); fermer.emit(null)">
      <header>
        <div>
          <h2 id="zone-titre">{{ arret() ? 'Arrêt ' + (arret()!.rang + 1) + ' : choisir la zone de prise en charge' : 'Ajouter une zone de prise en charge' }}</h2>
          <p>Recherchez un lieu pour vous y rendre, puis dessinez la zone : « Tracer » (cliquez chaque coin), « Rectangle » (deux clics) ou une forme prête.
            Cliquez ensuite sur une zone pour l’ajuster : glissez un coin, cliquez la poignée au milieu d’un côté pour ajouter un coin, double-cliquez un coin pour le supprimer.
            @if (arret()) { Pour un endroit précis, cliquez simplement sur la carte. }</p>
        </div>
        <label class="vue"><input type="checkbox" [checked]="vueClient()" (change)="basculerVue()" /> Afficher la vue client</label>
        <button type="button" class="btn icon" aria-label="Fermer" (click)="fermer.emit(null)">✕</button>
      </header>
      <div class="scene">
        <app-recherche-lieu class="cherche" (choisi)="aller($event)" />
        <div #zone class="plan" [class.trace]="outil() !== null"></div>
        @if (choisie() !== null && outil() === null && !vueClient()) {
          <div class="menu-zone">
            @if (!arret()) { <button type="button" (click)="basculerExclusion()">{{ exclue() ? 'Transformer en zone de prise en charge' : 'Transformer en zone d’exclusion' }}</button> }
            <button type="button" (click)="supprimer()">Supprimer la zone</button>
          </div>
        }
        @if (panne()) { <p class="aide" role="alert">La carte n’a pas pu être chargée. Vérifiez votre connexion.</p> }
        @else if (aide()) { <p class="aide" role="status">{{ aide() }}</p> }
        <div class="outils">
          @if (arret()) {
            <input class="input nom-arret" maxlength="200" aria-label="Nom de l’arrêt" [value]="nom()" (input)="ecrire($any($event.target).value)"
              [placeholder]="attente() ? 'Recherche du nom…' : 'Nom de l’arrêt (se remplit tout seul)'" />
          }
          @for (o of outils; track o.cle) {
            <button type="button" class="btn sm icon" [class.blue]="outil() === o.cle" [disabled]="pleine()" [attr.aria-label]="o.nom" [attr.aria-pressed]="outil() === o.cle" [title]="o.nom" (click)="commencer(o.cle)"><svg viewBox="0 0 24 24"><path [attr.d]="o.trace" /></svg></button>
          }
          <i></i>
          @for (f of formes; track f.cotes) {
            <button type="button" class="btn sm icon" [disabled]="pleine()" [attr.aria-label]="f.nom" [title]="f.nom" (click)="forme(f.cotes)"><svg viewBox="0 0 24 24"><path [attr.d]="f.trace" /></svg></button>
          }
          <i></i>
          @if (outil() === 'trace' && encours() > 2) { <button type="button" class="btn sm blue" (click)="terminer()">Terminer le tracé</button> }
          <button type="button" class="reset" [disabled]="!nombre() && !point() && outil() === null" (click)="reinitialiser()">Tout réinitialiser</button>
          <button type="button" class="btn sm primary" [disabled]="outil() !== null || (!!arret() && (!nom().trim() || (!nombre() && !point())))" (click)="enregistrer()">Enregistrer</button>
          <button type="button" class="btn sm" (click)="fermer.emit(null)">Annuler</button>
        </div>
      </div>
    </dialog>
  `,
  styleUrl: './zone-editeur.scss',
  encapsulation: ViewEncapsulation.None,
})
export class ZoneEditeur {
  readonly zone = input<PointZone[]>([]);
  /** Les coins de toutes les zones, ou null si l'utilisateur annule. */
  readonly fermer = output<PointZone[] | null>();
  readonly arret = input<{ rang: number; arret: ArretDepart } | null>(null);
  readonly lieu = output<LieuDessine>();
  readonly nom = signal('');
  readonly attente = signal(false);
  /** Arrêt sans zone : le point cliqué. */
  readonly point = signal<[number, number] | null>(null);

  readonly outils = [
    { cle: 'trace' as const, nom: 'Tracer', trace: 'M4 20l3-10 7-3 3 3-3 7zM4 20l6-6M14 7l3-3 3 3-3 3' },
    { cle: 'rectangle' as const, nom: 'Rectangle', trace: 'M7 5h10M7 19h10M5 7v10M19 7v10M3 3h4v4H3zM17 3h4v4h-4zM3 17h4v4H3zM17 17h4v4h-4z' },
  ];
  readonly formes = [
    { cotes: 4, nom: 'Carré', trace: 'M5 5h14v14H5z' },
    { cotes: 3, nom: 'Triangle', trace: 'M12 4l9 16H3z' },
    { cotes: 5, nom: 'Pentagone', trace: 'M12 3l9 7-3.5 10h-11L3 10z' },
    { cotes: 6, nom: 'Hexagone', trace: 'M7 4h10l5 8-5 8H7l-5-8z' },
  ];
  readonly outil = signal<'trace' | 'rectangle' | null>(null);
  readonly vueClient = signal(false);
  readonly choisie = signal<number | null>(null);
  readonly exclue = signal(false);
  readonly nombre = signal(0);
  /** Coins déjà posés de la zone en cours de tracé. */
  readonly encours = signal(0);
  readonly aide = signal('');
  readonly panne = signal(false);

  private readonly boite = viewChild.required<ElementRef<HTMLDialogElement>>('boite');
  private readonly plan = viewChild.required<ElementRef<HTMLElement>>('zone');
  private zones: Zone[] = [];
  private trace: [number, number][] = [];
  private L?: typeof Leaflet;
  private carte?: Leaflet.Map;
  private calque?: Leaflet.LayerGroup;
  private detruit = false;
  private readonly noms = inject(NomLieu);
  private minuterie?: ReturnType<typeof setTimeout>;
  /** Vrai si le nom vient d'une saisie ou d'une recherche : un dessin ne le remplace pas. */
  private nomChoisi = false;
  private demande = 0;

  constructor() {
    afterNextRender(() => {
      this.boite().nativeElement.showModal();
      void this.creer();
    });
    inject(DestroyRef).onDestroy(() => { this.detruit = true; clearTimeout(this.minuterie); this.carte?.remove(); });
  }

  private async creer() {
    const a = this.arret()?.arret;
    this.zones = a ? (a.coins ? [{ coins: a.coins.map(([x, y]) => [x, y]), exclusion: false }] : []) : enZones(this.zone());
    if (a) {
      this.ecrire(a.nom);
      if (!a.coins && a.latitude != null && a.longitude != null) this.point.set([a.latitude, a.longitude]);
    }
    this.nombre.set(this.zones.length);
    try {
      chargerStyle();
      const module = await import('leaflet');
      if (this.detruit) return;
      const L = this.L = ((module as { default?: typeof Leaflet }).default ?? module) as typeof Leaflet;
      const carte = this.carte = L.map(this.plan().nativeElement, { doubleClickZoom: false, zoomControl: false }).setView([34.8, 10], 7);
      L.control.zoom({ position: 'bottomright' }).addTo(carte);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
      }).addTo(carte);
      this.calque = L.layerGroup().addTo(carte);
      carte.on('click', (e: Leaflet.LeafletMouseEvent) => this.cliquer(e.latlng.wrap()));
      if (this.point()) carte.setView(this.point()!, 12);
      if (this.zones.length) carte.fitBounds(L.latLngBounds(this.zones.flatMap((z) => z.coins)), { padding: [60, 60], maxZoom: 13 });
      this.choisir(this.zones.length === 1 ? 0 : null);
    } catch {
      this.panne.set(true);
    }
  }

  enregistrer() {
    if (!this.arret()) { this.fermer.emit(enPoints(this.zones)); return; }
    const coins = this.zones[0]?.coins, [latitude, longitude] = (coins ? centre(coins) : this.point()!).map((v) => Math.round(v * 1e6) / 1e6);
    this.lieu.emit({ nom: this.nom().trim(), latitude, longitude, coins });
  }

  // ----- Nom de l'arrêt -----
  ecrire(nom: string) {
    clearTimeout(this.minuterie);
    this.demande++;
    this.attente.set(false);
    this.nom.set(nom);
    this.nomChoisi = !!nom.trim();
  }

  /** Cherche le nom de l'endroit dessiné. Un court délai évite d'interroger le service à chaque clic d'une série. */
  private nommer([latitude, longitude]: [number, number]) {
    if (!this.arret() || this.nomChoisi) return;
    clearTimeout(this.minuterie);
    const demande = ++this.demande;
    this.nom.set('');
    this.attente.set(true);
    this.minuterie = setTimeout(() => this.noms.chercher({ latitude, longitude }).subscribe((nom) => {
      if (demande !== this.demande || this.detruit) return;
      this.nom.set(nom);
      this.attente.set(false);
    }), 500);
  }

  pleine() { return this.nombre() >= ZONES_MAX; }

  aller(p: Position & { nom: string }) {
    this.carte?.setView([p.latitude, p.longitude], 11);
    if (!this.arret()) return;
    this.ecrire(p.nom);
    if (!this.zones.length) this.point.set([p.latitude, p.longitude]);
    this.dessiner();
  }

  commencer(outil: 'trace' | 'rectangle') {
    this.trace = [];
    this.vueClient.set(false);
    this.choisir(null);
    this.outil.set(outil);
    this.aide.set(outil === 'trace' ? 'Cliquez pour placer chaque coin, puis « Terminer le tracé ».' : 'Cliquez sur un coin, puis sur le coin opposé.');
    this.dessiner();
  }

  terminer() { this.ajouter(this.trace); }

  private ajouter(coins: [number, number][]) {
    if (this.arret()) { this.zones = []; this.point.set(null); } // un arrêt n'a qu'une zone
    this.nommer(centre(coins));
    this.zones.push({ coins, exclusion: false });
    this.finOutil();
    this.choisir(this.zones.length - 1);
  }

  private finOutil() {
    this.trace = [];
    this.outil.set(null);
    this.aide.set('');
  }

  private choisir(i: number | null) {
    this.choisie.set(i);
    this.exclue.set(i !== null && this.zones[i].exclusion);
    this.dessiner();
  }

  basculerExclusion() {
    const i = this.choisie()!;
    this.zones[i].exclusion = !this.zones[i].exclusion;
    this.choisir(i);
  }

  supprimer() {
    this.zones.splice(this.choisie()!, 1);
    this.choisir(null);
  }

  reinitialiser() {
    this.zones = [];
    this.point.set(null);
    this.ecrire('');
    this.finOutil();
    this.choisir(null);
  }

  basculerVue() {
    this.finOutil();
    this.vueClient.update((v) => !v);
    this.dessiner();
  }

  /** Forme régulière au centre de l'écran, d'environ la moitié de sa hauteur. */
  forme(cotes: number) {
    if (!this.carte) return;
    const taille = this.carte.getSize(), rayon = Math.min(taille.x, taille.y) / 4;
    const depart = cotes === 4 ? -Math.PI / 4 : cotes === 6 ? 0 : -Math.PI / 2;
    this.vueClient.set(false);
    this.ajouter(Array.from({ length: cotes }, (_, i) => {
      const angle = depart + (i * 2 * Math.PI) / cotes;
      const p = this.carte!.containerPointToLatLng([taille.x / 2 + rayon * Math.cos(angle), taille.y / 2 + rayon * Math.sin(angle)]);
      return [p.lat, p.lng] as [number, number];
    }));
  }

  private cliquer({ lat, lng }: { lat: number; lng: number }) {
    if (this.outil() === 'trace') {
      if (this.trace.length < COINS_MAX) this.trace.push([lat, lng]);
      this.dessiner();
    } else if (this.outil() === 'rectangle') {
      if (!this.trace.length) { this.trace = [[lat, lng]]; this.dessiner(); return; }
      const [a, b] = this.trace[0];
      if (a !== lat && b !== lng) this.ajouter([[a, b], [a, lng], [lat, lng], [lat, b]]);
    } else if (this.arret() && !this.zones.length) {
      this.point.set([lat, lng]);
      this.nomChoisi = false;
      this.nommer([lat, lng]);
      this.dessiner();
    }
  }

  private dessiner() {
    const { L, calque } = this;
    this.nombre.set(this.zones.length);
    this.encours.set(this.trace.length);
    if (!L || !calque) return;
    calque.clearLayers();
    const enTrace = this.outil() !== null;
    const icone = (classe: string, taille: number) => L.divIcon({ className: classe, iconSize: [taille, taille] });

    this.zones.forEach((z, rang) => {
      const active = rang === this.choisie() && !this.vueClient() && !enTrace;
      const contour = L.polygon(z.coins, { color: couleurZone(z.exclusion), weight: active ? 3 : 2, fillOpacity: active ? .3 : .18, interactive: !enTrace && !this.vueClient(), bubblingMouseEvents: false }).addTo(calque);
      contour.on('click', () => this.choisir(rang));
      if (!active) return;
      z.coins.forEach((coin, i) => {
        const marque = L.marker(coin, { icon: icone('zone-coin', 16), draggable: true, title: 'Glisser pour déplacer, double-clic pour supprimer' }).addTo(calque);
        marque.on('drag', () => {
          const { lat, lng } = marque.getLatLng();
          z.coins[i] = [lat, lng];
          contour.setLatLngs(z.coins);
        });
        marque.on('dragend', () => this.dessiner());
        marque.on('dblclick', () => { if (z.coins.length > 3) { z.coins.splice(i, 1); this.dessiner(); } });
        const suivant = z.coins[(i + 1) % z.coins.length];
        const milieu: [number, number] = [(coin[0] + suivant[0]) / 2, (coin[1] + suivant[1]) / 2];
        L.marker(milieu, { icon: icone('zone-milieu', 12), title: 'Ajouter un coin' }).addTo(calque)
          .on('click', () => { if (z.coins.length < COINS_MAX) { z.coins.splice(i + 1, 0, milieu); this.dessiner(); } });
      });
    });

    if (this.point()) L.circleMarker(this.point()!, { radius: 9, color: '#fff', weight: 3, fillColor: '#f26a1b', fillOpacity: 1, interactive: false }).addTo(calque);
    if (!this.trace.length) return;
    L.polyline(this.trace, { color: couleurZone(false), weight: 2 }).addTo(calque);
    this.trace.forEach((coin, i) => {
      const marque = L.marker(coin, { icon: icone('zone-coin', 16) }).addTo(calque);
      if (i === 0) marque.on('click', () => { if (this.outil() === 'trace' && this.trace.length > 2) this.terminer(); });
    });
  }
}
