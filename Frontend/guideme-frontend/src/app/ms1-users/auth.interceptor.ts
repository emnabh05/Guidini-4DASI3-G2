import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { MS2_URL } from '../ms2-produit-offreTouristique/api';
import { Session } from './session';

/**
 * Ajoute l'identité aux appels MS2 : le jeton MS1 s'il existe, sinon (développement)
 * les en-têtes lus par le filtre « dev » de MS2.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const session = inject(Session);
  if (!req.url.startsWith(MS2_URL)) return next(req);

  const jeton = localStorage.getItem('token');
  if (jeton) return next(req.clone({ setHeaders: { Authorization: `Bearer ${jeton}` } }));

  const u = session.utilisateur();
  return next(u ? req.clone({ setHeaders: { 'X-Dev-User': String(u.id), 'X-Dev-Role': u.role } }) : req);
};
