import { ArretDepart, PointZone } from '../admin/catalogue.model';

/** Une zone dessinée : on y prend les clients en charge, ou on les en exclut. */
export interface Zone {
  coins: [number, number][];
  exclusion: boolean;
}

/** MS2 garde tous les coins dans une seule liste ; `numero` dit à quelle zone chacun appartient. */
export function enZones(points: PointZone[]): Zone[] {
  const zones = new Map<number, Zone>();
  for (const p of points) {
    const numero = p.numero ?? 0;
    if (!zones.has(numero)) zones.set(numero, { coins: [], exclusion: !!p.exclusion });
    zones.get(numero)!.coins.push([p.latitude, p.longitude]);
  }
  return [...zones.values()];
}

const arrondi = (v: number) => Math.round(v * 1e6) / 1e6;

export const enPoints = (zones: Zone[]): PointZone[] =>
  zones.flatMap((z, numero) => z.coins.map(([a, b]) => ({ latitude: arrondi(a), longitude: arrondi(b), numero, exclusion: z.exclusion })));

/** Zones des arrêts : chacune porte le rang de son arrêt. */
export const zonesArrets = (arrets: ArretDepart[]): PointZone[] =>
  arrets.flatMap((a, numero) => (a.coins ?? []).map(([x, y]) => ({ latitude: arrondi(x), longitude: arrondi(y), numero, exclusion: false })));

/** Rend à chaque arrêt sa zone. */
export const avecZones = (arrets: ArretDepart[], points: PointZone[]): ArretDepart[] => arrets.map((a, i) => {
  const coins = points.filter((z) => (z.numero ?? 0) === i).map((z): [number, number] => [z.latitude, z.longitude]);
  return coins.length ? { ...a, coins } : a;
});

export const couleurZone = (exclusion: boolean) => (exclusion ? '#c0392b' : '#2f7d5b');

/** « 2 zones de prise en charge, 1 zone d'exclusion » */
export function resumeZones(points: PointZone[]): string {
  const zones = enZones(points), exclues = zones.filter((z) => z.exclusion).length, prises = zones.length - exclues;
  return [prises && `${prises} zone${prises > 1 ? 's' : ''} de prise en charge`, exclues && `${exclues} zone${exclues > 1 ? 's' : ''} d’exclusion`].filter(Boolean).join(', ');
}
