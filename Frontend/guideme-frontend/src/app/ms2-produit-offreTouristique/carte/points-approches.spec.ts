import { EtapeCircuit, Produit } from '../admin/catalogue.model';
import { pointsApproches } from './points-approches';

describe('Points placés d’après les noms de lieux', () => {
  const villes = [{ lieu: 'El Jem', latitude: 35.3, longitude: 10.7 }, { lieu: 'Douz', latitude: 33.5, longitude: 9 }];
  const etape = (lieu: string, numeroJour = 1) => ({ lieu, numeroJour }) as EtapeCircuit;

  it('regroupe les étapes qui se suivent dans la même ville', () => {
    const points = pointsApproches({} as Produit, [etape('El Jem'), etape('el jem '), etape('Inconnu'), etape('Douz', 2), etape('El Jem', 2)], villes);
    expect(points.map((p) => [p.titre, p.numero, p.etapes])).toEqual([['El Jem', 1, [0, 1]], ['Douz', 2, [3]], ['El Jem', 3, [4]]]);
  });

  it('montre la destination d’une activité, ou rien si elle est inconnue', () => {
    expect(pointsApproches({ adresse: 'Rue 1' } as Produit, [], villes)[0]).toMatchObject({ titre: 'El Jem', sousTitre: 'Rue 1', approche: true });
    expect(pointsApproches({} as Produit, [], [])).toEqual([]);
  });
});
