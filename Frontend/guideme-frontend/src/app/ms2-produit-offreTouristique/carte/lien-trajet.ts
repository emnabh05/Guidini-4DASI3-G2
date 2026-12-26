/** Google Maps accepte au plus 9 étapes entre le départ et l'arrivée. */
const ETAPES_MAX = 9;

/**
 * Lien Google Maps, ouvert par l'application sur un téléphone. Un seul lieu : sa position.
 * Plusieurs : le trajet en voiture de l'un à l'autre, dans l'ordre (sans répétition consécutive).
 */
export function lienTrajet(lieux: string[]): string {
  const suite = lieux.filter((lieu, i) => lieu !== lieux[i - 1]);
  if (suite.length < 2) return `https://www.google.com/maps/search/?${new URLSearchParams({ api: '1', query: suite[0] ?? '' })}`;
  const etapes = suite.slice(1, -1).slice(0, ETAPES_MAX);
  return `https://www.google.com/maps/dir/?${new URLSearchParams({
    api: '1', origin: suite[0], destination: suite.at(-1)!, ...(etapes.length ? { waypoints: etapes.join('|') } : {}), travelmode: 'driving',
  })}`;
}
