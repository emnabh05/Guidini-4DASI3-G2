import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Session } from './session';

/** N'autorise l'accès qu'aux utilisateurs réellement connectés (jeton MS1 valide) avec l'un des rôles donnés. */
export const roleGuard = (...roles: string[]): CanActivateFn => () => {
  const session = inject(Session);
  const utilisateur = session.connecte();
  if (utilisateur && roles.includes(utilisateur.role)) return true;
  return inject(Router).createUrlTree(['/login']);
};