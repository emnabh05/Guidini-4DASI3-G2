import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap } from 'rxjs';
import { Session } from './session';

/** Seule la Gateway reçoit le jeton : jamais d'autre domaine (pas de fuite du Bearer vers un tiers). */
const GATEWAY = 'http://localhost:8080';

function versLaGateway(url: string): boolean {
  return url.startsWith('/api/') || url === GATEWAY || url.startsWith(GATEWAY + '/');
}

/** Ajoute le Bearer token Keycloak (rafraîchi si besoin) aux appels vers la Gateway. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  if (!versLaGateway(req.url) || typeof window === 'undefined') return next(req);
  return from(inject(Session).jetonPourAppel()).pipe(
    switchMap((jeton) => next(jeton ? req.clone({ setHeaders: { Authorization: `Bearer ${jeton}` } }) : req)),
  );
};
