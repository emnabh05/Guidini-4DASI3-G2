import { EtapeCircuit, Produit } from '../admin/catalogue.model';
import { couleurJour } from '../programme/programme';
import { PointCarte, Position } from './carte-lieux';

const cle = (lieu: string) => lieu.trim().toLowerCase();

/** Ville placée d'après son nom, avec le rang des étapes du programme qui s'y passent à la suite. */
export interface PointApproche extends PointCarte { etapes: number[]; }

/** Points d'un produit sans position précise : une ville par arrêt du circuit, sinon la destination. */
export function pointsApproches(p: Produit, etapes: EtapeCircuit[], villes: (Position & { lieu: string })[]): PointApproche[] {
  if (!etapes.length) {
    const ville = villes[0];
    return ville ? [{ latitude: ville.latitude, longitude: ville.longitude, titre: ville.lieu, sousTitre: p.adresse || '', approche: true, etapes: [] }] : [];
  }
  const points: PointApproche[] = [];
  let precedent = '';
  etapes.forEach((e, i) => {
    const ville = villes.find((v) => cle(v.lieu) === cle(e.lieu));
    if (ville && cle(e.lieu) === precedent) points.at(-1)!.etapes.push(i);
    else if (ville) {
      points.push({ latitude: ville.latitude, longitude: ville.longitude, titre: e.lieu.trim(), sousTitre: `Jour ${e.numeroJour}`,
        numero: points.length + 1, couleur: couleurJour(e.numeroJour), approche: true, etapes: [i] });
    }
    precedent = ville ? cle(e.lieu) : '';
  });
  return points;
}
