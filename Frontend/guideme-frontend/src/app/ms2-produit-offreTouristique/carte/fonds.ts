import type * as Leaflet from 'leaflet';

const OSM = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';

export type Fond = 'plan' | 'satellite';

/** Plan détaillé d'OpenStreetMap, utile pour placer un point avec précision. */
export const planPrecis = (L: typeof Leaflet) => L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: OSM });

/** Plan clair aux couleurs du sable, avec le relief et les routes principales. */
export const planClair = (L: typeof Leaflet) => L.tileLayer(`${ESRI}/World_Street_Map/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 16, attribution: `&copy; Esri, ${OSM}` });

/** Plan presque blanc, sous les couleurs de la météo. */
export const planPale = (L: typeof Leaflet) => L.tileLayer(`${ESRI}/World_Topo_Map/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 17, attribution: `&copy; Esri, ${OSM}` });

/** Photos satellite, avec les noms de villes par-dessus. */
export const satellite = (L: typeof Leaflet) => L.layerGroup([
  L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 17, attribution: 'Images &copy; Esri, Maxar, Earthstar Geographics' }),
  L.tileLayer(`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`, { maxZoom: 19, maxNativeZoom: 17 }),
]);

/** Tracé compressé (« encoded polyline », précision 5) → positions. */
export function decoder(trace: string): [number, number][] {
  const positions: [number, number][] = [], cumul = [0, 0];
  for (let i = 0, axe = 0; i < trace.length; axe ^= 1) {
    let valeur = 0, decalage = 0, morceau: number;
    do {
      morceau = trace.charCodeAt(i++) - 63;
      valeur |= (morceau & 31) << decalage;
      decalage += 5;
    } while (morceau >= 32);
    cumul[axe] += valeur & 1 ? ~(valeur >> 1) : valeur >> 1;
    if (axe) positions.push([cumul[0] / 1e5, cumul[1] / 1e5]);
  }
  return positions;
}

/** Route en voiture passant par les positions, dans l'ordre (service public OSRM). Null si elle n'est pas connue. */
export async function chercherRoute(positions: [number, number][]): Promise<[number, number][] | null> {
  const suite = positions.filter((p, i) => String(p) !== String(positions[i - 1]));
  if (suite.length < 2 || suite.length > 25) return null;
  try {
    const reponse = await fetch(`https://router.project-osrm.org/route/v1/driving/${suite.map(([lat, lon]) => `${lon},${lat}`).join(';')}?overview=full`,
      { signal: AbortSignal.timeout(8000), referrerPolicy: 'no-referrer' });
    if (!reponse.ok) return null;
    const trace = decoder((await reponse.json()).routes?.[0]?.geometry ?? '');
    return trace.length > 1 ? trace : null;
  } catch {
    return null;
  }
}
