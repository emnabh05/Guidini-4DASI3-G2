import { Component, computed, input } from '@angular/core';

const SOLEIL = 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2.500v2M12 19.500v2M2.5 12h2M19.5 12h2M5.3 5.300l1.4 1.400M17.3 17.300l1.4 1.400M5.3 18.700l1.4-1.400M17.3 6.700l1.4-1.4';
const LUNE = 'M20 14.500A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.500z';
const NUAGE = 'M7 18a4 4 0 0 1-.4-8A6 6 0 0 1 18 9.5 4.3 4.3 0 0 1 17.5 18z';
const NUAGE_HAUT = 'M7 15a4 4 0 0 1-.4-8A6 6 0 0 1 18 6.5 4.3 4.3 0 0 1 17.5 15z';
const PETIT_SOLEIL = 'M8 5.500V4M3.5 10H2M4.8 6.8 3.7 5.700M11.2 6.800l1.1-1.100M5 11.500a3.2 3.2 0 0 1 5.5-3.200M9.5 19.500a3.3 3.3 0 0 1-.3-6.6 5 5 0 0 1 9.4-.4 3.6 3.6 0 0 1-.4 7z';

/** Icônes au trait, nommées par MS2. */
const TRACES: Record<string, string> = {
  soleil: SOLEIL, lune: LUNE, 'nuit-nuageuse': 'M11 8.5A5 5 0 0 1 8 3.5a5 5 0 1 0 1 8M9.5 20a3.3 3.3 0 0 1-.3-6.6 5 5 0 0 1 9.4-.4 3.6 3.6 0 0 1-.4 7z', eclaircies: PETIT_SOLEIL, nuages: NUAGE,
  pluie: `${NUAGE_HAUT}M8 18l-1 3M12 18l-1 3M16 18l-1 3`, orage: `${NUAGE_HAUT}M13 13l-3 4h4l-3 4`,
  neige: `${NUAGE_HAUT}M8 19h.01M12 18h.01M16 19h.01M10 21.5h.01M14 21.5h.01`, brouillard: 'M4 8h13M7 12h13M4 16h13',
};

@Component({
  selector: 'app-icone-meteo',
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="trace()" /></svg>`,
  styles: `:host { display: inline-flex; } svg { width: 1em; height: 1em; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }`,
})
export class IconeMeteo {
  readonly code = input.required<string>();
  readonly trace = computed(() => TRACES[this.code()] ?? NUAGE);
}
