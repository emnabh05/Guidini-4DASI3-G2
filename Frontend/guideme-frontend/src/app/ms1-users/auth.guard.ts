import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Session } from './session';

/** N'autorise l'accès qu'aux utilisateurs réellement connectés (jeton MS1 valide) avec l'un des rôles donnés.
 * Un visiteur est envoyé vers la connexion, puis ramené à la page demandée (`retour`). */
export const roleGuard = (...roles: string[]): CanActivateFn => (_route, state) => {
  const session = inject(Session);
  const utilisateur = session.connecte();
  if (utilisateur && roles.includes(utilisateur.role)) return true;
  // Connecté avec un autre rôle : /login le renvoie vers son espace (sans `retour`, sinon boucle).
  return inject(Router).createUrlTree(['/login'], utilisateur ? {} : { queryParams: { retour: state.url } });
};

/** /profil : chacun voit son profil dans son propre espace, avec la barre de cet espace. */
export const profilEspace: CanActivateFn = () => {
  const espaces: Record<string, string> = { TOURISTE: '/touriste/profil', PRESTATAIRE: '/prestataire/profil', ADMIN: '/admin/profil', GUIDE: '/professionnel/profil', CHAUFFEUR: '/professionnel/profil' };
  const url = espaces[inject(Session).connecte()?.role ?? ''];
  return url ? inject(Router).createUrlTree([url]) : true;
};
