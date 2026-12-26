/** États d'animation de la mascotte. */
export type RobotEtat = 'IDLE' | 'WELCOME' | 'WAVE' | 'POINT_LOGIN' | 'POINT_REGISTER' | 'FOLLOW_CURSOR' | 'LOADING' | 'SUCCESS';

/** États demandés par la page ; les autres s'enchaînent tout seuls. */
export type RobotDemande = Extract<RobotEtat, 'POINT_LOGIN' | 'POINT_REGISTER' | 'LOADING' | 'SUCCESS'>;

export const FIN_APPARITION = 1.1;
export const FIN_SALUT = 3.8;
/** Première invitation à se connecter, puis une toutes les PERIODE secondes. */
export const PREMIERE_INVITATION = 6;
export const DUREE_INVITATION = 3.4;
export const PERIODE = 16;
/** Le robot cesse de suivre le curseur après ce temps sans mouvement. */
export const SUIVI = 2.5;

/**
 * État courant. La demande de la page passe toujours en premier.
 * @param t secondes depuis l'ouverture
 * @param curseur secondes depuis le dernier mouvement de la souris (Infinity : aucun)
 */
export function etatCourant(t: number, demande: RobotDemande | null, curseur = Infinity): RobotEtat {
  if (demande) return demande;
  if (t < FIN_APPARITION) return 'WELCOME';
  if (t < FIN_SALUT) return 'WAVE';
  if (t >= PREMIERE_INVITATION && (t - PREMIERE_INVITATION) % PERIODE < DUREE_INVITATION) return 'POINT_LOGIN';
  return curseur < SUIVI ? 'FOLLOW_CURSOR' : 'IDLE';
}
