import { Component, inject, output, signal } from '@angular/core';
import { HttpBackend, HttpClient, HttpParams } from '@angular/common/http';
import { Position } from './carte-lieux';

interface Lieu { display_name: string; lat: string; lon: string; }

/**
 * Recherche d'une adresse en Tunisie avec Nominatim (OpenStreetMap).
 * Elle part au clic ou avec Entrée, jamais à chaque lettre : c'est la règle d'usage de ce service gratuit.
 */
@Component({
  selector: 'app-recherche-lieu',
  template: `
    <div class="barre">
      <input #champ class="input" type="search" placeholder="Rechercher un hôtel, une adresse ou un lieu…" aria-label="Rechercher un lieu"
        (keydown.enter)="$event.preventDefault(); chercher(champ.value)" />
      <button type="button" class="btn" [disabled]="attente()" (click)="chercher(champ.value)">{{ attente() ? 'Recherche…' : 'Rechercher' }}</button>
    </div>
    @if (info(); as texte) { <p role="status">{{ texte }}</p> }
    @if (lieux().length) {
      <ul>
        @for (l of lieux(); track $index) { <li><button type="button" (click)="prendre(l)">{{ l.display_name }}</button></li> }
      </ul>
    }
  `,
  styles: `
    :host { display: block; position: relative; }
    .barre { display: flex; gap: 8px; }
    .barre .input { flex: 1; min-width: 0; }
    p { font-size: 12.5px; margin-top: 6px; }
    ul { position: absolute; z-index: 1200; left: 0; right: 0; top: 46px; margin: 0; padding: 4px; list-style: none; background: #fff; border: 1px solid #d6e0f0; border-radius: 10px; box-shadow: 0 10px 26px rgba(11,42,111,.16); }
    li button { width: 100%; padding: 9px 10px; border: 0; border-radius: 7px; background: none; text-align: left; font-size: 13px; cursor: pointer; }
    li button:hover, li button:focus-visible { background: #f3f6fc; }
  `,
})
export class RechercheLieu {
  readonly choisi = output<Position & { nom: string }>();
  /** Sans intercepteur : le jeton de connexion ne doit jamais partir vers un service extérieur. */
  private readonly http = new HttpClient(inject(HttpBackend));
  readonly lieux = signal<Lieu[]>([]);
  readonly attente = signal(false);
  readonly info = signal('');

  chercher(texte: string) {
    if (texte.trim().length < 3 || this.attente()) return;
    this.attente.set(true);
    this.info.set('');
    this.lieux.set([]);
    const params = new HttpParams({ fromObject: { q: texte.trim(), format: 'jsonv2', limit: 5, countrycodes: 'tn', 'accept-language': 'fr' } });
    this.http.get<Lieu[]>('https://nominatim.openstreetmap.org/search', { params }).subscribe({
      next: (liste) => {
        this.attente.set(false);
        this.lieux.set(liste);
        if (!liste.length) this.info.set('Aucun lieu trouvé. Essayez un nom plus simple, ou cliquez sur la carte.');
      },
      error: () => { this.attente.set(false); this.info.set('Recherche indisponible : cliquez directement sur la carte.'); },
    });
  }

  prendre(l: Lieu) {
    this.lieux.set([]);
    this.choisi.emit({ latitude: Number(Number(l.lat).toFixed(6)), longitude: Number(Number(l.lon).toFixed(6)), nom: l.display_name.split(',').slice(0, 2).join(',').trim() });
  }
}
