import { dureeLabel } from './catalogue.model';

describe('dureeLabel', () => {
  const activite = (dureeMinutes: number) => dureeLabel({ categorie: 'ACTIVITE', dureeMinutes });

  it('écrit les minutes sur deux chiffres', () => {
    expect(activite(122)).toBe('2 h 02');
    expect(activite(150)).toBe('2 h 30');
    expect(activite(120)).toBe('2 heures');
    expect(activite(45)).toBe('45 min');
  });
});
