import { EtapeCircuit, TypeEtape } from '../admin/catalogue.model';

/** Types de moments d'un programme, avec leur icône (tracé SVG 24 × 24). */
export const TYPES_ETAPE: { cle: TypeEtape; label: string; icone: string }[] = [
  { cle: 'TRANSFERT', label: 'Transfert', icone: 'M5 17H3V7a1 1 0 0 1 1-1h10l4 5h2a1 1 0 0 1 1 1v5h-2M9 17h6M5 17.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0M15 17.5a2 2 0 1 0 4 0 2 2 0 1 0-4 0' },
  { cle: 'VISITE', label: 'Visite', icone: 'M4 20h16M5 9h14l-7-5-7 5ZM7 9v8M12 9v8M17 9v8' },
  { cle: 'ACTIVITE', label: 'Activité', icone: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM15.5 8.5l-2 5-5 2 2-5 5-2Z' },
  { cle: 'REPAS', label: 'Repas', icone: 'M7 3v18M4.5 3v4a2.5 2.5 0 0 0 5 0V3M17 3c-2 1.5-2.5 4-2.5 8H17M17 3v18' },
  { cle: 'PAUSE', label: 'Pause', icone: 'M5 8h11v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4V8ZM16 9h1.5a2.5 2.5 0 0 1 0 5H16M8 3v2M12 3v2M5 21h11' },
  { cle: 'NUIT', label: 'Nuit', icone: 'M20 14.5A8.5 8.5 0 1 1 9.5 4 6.8 6.8 0 0 0 20 14.5Z' },
];

const ICONE_LIEU = 'M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11ZM14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0Z';

/** Moments fréquents reconnus à leur titre : une icône plus parlante que celle du type. */
const ICONES_TITRE: [RegExp, string][] = [
  [/prise en charge/i, 'M5 4h14a1 1 0 0 1 1 1v12H4V5a1 1 0 0 1 1-1ZM4 11h16M7 17v3M17 17v3M8 14h.01M16 14h.01'],
  [/soleil/i, 'M4 18h16M7 14.5a5 5 0 0 1 10 0M12 4v3M4.5 8.5l2 2M19.5 8.5l-2 2M8 21h8'],
  [/\b(marche|randonnée|à pied)\b/i, 'M8 4c2 0 2.5 2 2.5 4S9.5 11 8 11s-2.5-1-2.5-3S6 4 8 4ZM6 13.5h4M16 9c2 0 2.5 2 2.5 4s-1 3-2.5 3-2.5-1-2.5-3 .5-4 2.5-4ZM14 18.5h4'],
  [/\b(retour|arrivée)\b/i, 'M6 21V4M6 5h11l-2.5 4 2.5 4H6'],
];

/** Icône d'une étape ; celles créées avant les types gardent l'icône d'un lieu. */
export function iconeEtape(e: EtapeCircuit): string {
  const parTitre = e.type === 'REPAS' || e.type === 'NUIT' ? undefined : ICONES_TITRE.find(([mot]) => mot.test(e.titre ?? ''))?.[1];
  return parTitre ?? TYPES_ETAPE.find((t) => t.cle === e.type)?.icone ?? ICONE_LIEU;
}
export const typeEtapeLabel = (e: EtapeCircuit) => TYPES_ETAPE.find((t) => t.cle === e.type)?.label ?? '';
export const titreEtape = (e: EtapeCircuit) => e.titre?.trim() || e.lieu;

const COULEURS_JOURS = ['#c2512f', '#2f5d6e', '#9a7120', '#4b7a52', '#7a4a78', '#3f5aa6'];
export const couleurJour = (jour: number) => COULEURS_JOURS[(jour - 1) % COULEURS_JOURS.length];

const enMinutes = (heure: string) => Number(heure.slice(0, 2)) * 60 + Number(heure.slice(3, 5));

/** Durée d'une étape : celle saisie, sinon l'écart entre ses deux heures. */
export function dureeEtape(e: EtapeCircuit): number {
  if (e.dureeMinutes) return e.dureeMinutes;
  return e.heureDebut && e.heureFin ? Math.max(0, enMinutes(e.heureFin) - enMinutes(e.heureDebut)) : 0;
}

/** Heure de fin déduite du début et de la durée ; vide si l'un manque ou si l'étape finit après minuit. */
export function heureFin(debut: string | undefined, minutes: number | null | undefined): string {
  if (!debut || !minutes) return '';
  const fin = enMinutes(debut) + minutes;
  return fin < 1440 ? `${String(Math.floor(fin / 60)).padStart(2, '0')}:${String(fin % 60).padStart(2, '0')}` : '';
}

/** 30 min, 1 h 30, 2 h. */
export function minutesLabel(m: number): string {
  if (m < 60) return `${m} min`;
  return m % 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m / 60} h`;
}
