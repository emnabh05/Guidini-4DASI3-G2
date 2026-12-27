import { CarteMeteo, Couche } from './meteo.service';

type Etape = [valeur: number, r: number, v: number, b: number, opacite: number];
export interface Echelle { cle: Couche; nom: string; unite: string; icone: string; etapes: Etape[]; }

/** Couches de la carte, avec leur échelle de couleurs. */
export const ECHELLES: Echelle[] = [
  { cle: 'temperature', nom: 'Température', unite: '°C', icone: 'M14 14V5a2 2 0 0 0-4 0v9a4 4 0 1 0 4 0zM12 9v8',
    etapes: [[-5, 70, 80, 185, .6], [5, 75, 165, 235, .6], [11, 95, 210, 205, .6], [16, 130, 215, 120, .6], [22, 245, 220, 85, .6], [30, 245, 140, 55, .65], [40, 200, 45, 40, .7]] },
  { cle: 'pluie', nom: 'Pluie', unite: 'mm', icone: 'M12 4s6 6.5 6 10.5a6 6 0 0 1-12 0C6 10.5 12 4 12 4z',
    etapes: [[0, 90, 160, 235, .05], [.2, 90, 160, 235, .4], [1, 60, 110, 225, .6], [4, 80, 60, 190, .7], [10, 160, 40, 150, .75]] },
  { cle: 'pression', nom: 'Pression', unite: 'hPa', icone: 'M8 4v16M5 7l3-3 3 3M16 20V4M13 17l3 3 3-3',
    etapes: [[990, 60, 90, 190, .6], [1005, 95, 185, 225, .55], [1015, 170, 220, 150, .5], [1025, 245, 200, 90, .55], [1040, 215, 90, 60, .6]] },
  { cle: 'vent', nom: 'Vent', unite: 'km/h', icone: 'M3 9h11a2.5 2.5 0 1 0-2.5-2.5M3 13h15a2.5 2.5 0 1 1-2.5 2.5M3 17h7',
    etapes: [[0, 150, 215, 190, .3], [15, 110, 200, 160, .5], [30, 240, 210, 90, .6], [50, 235, 120, 60, .65], [80, 170, 40, 110, .7]] },
  { cle: 'nuages', nom: 'Nuages', unite: '%', icone: 'M7 18a4 4 0 0 1-.4-8A6 6 0 0 1 18 9.5 4.3 4.3 0 0 1 17.5 18z',
    etapes: [[0, 255, 255, 255, 0], [50, 190, 198, 212, .5], [100, 120, 130, 150, .75]] },
];

/** Couleur RVBA d'une valeur, interpolée entre deux étapes de l'échelle. */
export function couleur(etapes: Etape[], valeur: number): [number, number, number, number] {
  const i = etapes.findIndex((e) => e[0] >= valeur);
  const [bas, haut] = i === 0 ? [etapes[0], etapes[0]] : i < 0 ? [etapes.at(-1)!, etapes.at(-1)!] : [etapes[i - 1], etapes[i]];
  const t = haut[0] === bas[0] ? 0 : (valeur - bas[0]) / (haut[0] - bas[0]);
  const entre = (k: 1 | 2 | 3 | 4) => bas[k] + (haut[k] - bas[k]) * t;
  return [Math.round(entre(1)), Math.round(entre(2)), Math.round(entre(3)), entre(4)];
}

export const degrade = (etapes: Etape[]) => {
  const [min, max] = [etapes[0][0], etapes.at(-1)![0]];
  return `linear-gradient(90deg, ${etapes.map(([v, r, g, b, a]) => `rgb(${r} ${g} ${b} / ${Math.max(a, .15)}) ${Math.round((v - min) / (max - min) * 100)}%`).join(', ')})`;
};

/** Valeur entre les quatre points de grille voisins (x et y en rangs de colonne et de ligne). */
export function interpoler(valeurs: number[], colonnes: number, lignes: number, x: number, y: number) {
  const x0 = Math.min(Math.floor(x), colonnes - 2), y0 = Math.min(Math.floor(y), lignes - 2);
  const [dx, dy] = [x - x0, y - y0];
  const v = (c: number, l: number) => valeurs[l * colonnes + c];
  return (v(x0, y0) * (1 - dx) + v(x0 + 1, y0) * dx) * (1 - dy) + (v(x0, y0 + 1) * (1 - dx) + v(x0 + 1, y0 + 1) * dx) * dy;
}

const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360));
const latitude = (m: number) => (Math.atan(Math.exp(m)) - Math.PI / 4) * 360 / Math.PI;

/** Image colorée d'une couche, dans la même projection que la carte. */
export function peindre(carte: CarteMeteo, echelle: Echelle, heure: number): string {
  const valeurs = carte.couches[echelle.cle]?.[heure];
  const toile = document.createElement('canvas');
  const dessin = toile.getContext('2d');
  if (!valeurs || !dessin) return '';
  const [l, h] = [toile.width, toile.height] = [180, 240];
  const image = dessin.createImageData(l, h);
  const [sud, nord] = [mercator(carte.latitudes[0]), mercator(carte.latitudes.at(-1)!)];
  for (let y = 0; y < h; y++) {
    const rang = latitude(nord - (nord - sud) * y / (h - 1)) - carte.latitudes[0];
    for (let x = 0; x < l; x++) {
      const valeur = interpoler(valeurs, carte.longitudes.length, carte.latitudes.length, x / (l - 1) * (carte.longitudes.length - 1),
        Math.min(Math.max(rang, 0), carte.latitudes.length - 1));
      const [r, v, b, a] = couleur(echelle.etapes, valeur);
      image.data.set([r, v, b, Math.round(a * 255)], (y * l + x) * 4);
    }
  }
  dessin.putImageData(image, 0, 0);
  return toile.toDataURL();
}
