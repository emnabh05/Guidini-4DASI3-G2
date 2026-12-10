import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Session } from './session';

/** N'autorise l'accès qu'aux utilisateurs réellement connectés (jeton MS1) avec l'un des rôles donnés. */
export const roleGuard = (...roles: string[]): CanActivateFn => () => {
  const session = inject(Session);
  const utilisateur = session.utilisateur();
  if (utilisateur && session.token && roles.includes(utilisateur.role)) return true;
  return inject(Router).createUrlTree(['/login']);
};