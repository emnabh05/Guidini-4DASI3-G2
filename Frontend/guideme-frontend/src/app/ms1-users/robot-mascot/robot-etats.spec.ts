import { FIN_APPARITION, FIN_SALUT, PERIODE, PREMIERE_INVITATION, DUREE_INVITATION, etatCourant } from './robot-etats';

describe('états de la mascotte', () => {
  it('apparaît, salue, attend, puis montre le bouton de connexion', () => {
    expect(etatCourant(0, null)).toBe('WELCOME');
    expect(etatCourant(FIN_APPARITION, null)).toBe('WAVE');
    expect(etatCourant(FIN_SALUT, null)).toBe('IDLE');
    expect(etatCourant(PREMIERE_INVITATION, null)).toBe('POINT_LOGIN');
    expect(etatCourant(PREMIERE_INVITATION + DUREE_INVITATION, null)).toBe('IDLE');
    expect(etatCourant(PREMIERE_INVITATION + PERIODE, null)).toBe('POINT_LOGIN');
  });

  it('suit le curseur seulement quand il vient de bouger', () => {
    expect(etatCourant(FIN_SALUT, null, 0.1)).toBe('FOLLOW_CURSOR');
    expect(etatCourant(FIN_SALUT, null, 10)).toBe('IDLE');
  });

  it('donne la priorité aux actions de la page', () => {
    for (const demande of ['POINT_LOGIN', 'POINT_REGISTER', 'LOADING', 'SUCCESS'] as const) {
      expect(etatCourant(0, demande)).toBe(demande);
      expect(etatCourant(FIN_SALUT, demande, 0)).toBe(demande);
    }
  });
});
