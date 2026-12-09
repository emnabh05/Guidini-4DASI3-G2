import { HttpInterceptorFn } from '@angular/common/http';
import { MS2_URL } from '../ms2-produit-offreTouristique/api';

/** Ajoute le jeton MS1, quand il existera, aux appels MS2. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const apiMs4 = /^\/api\/(?:missions|offres|invitations|professionnels)(?:\/|\?|$)/.test(req.url);
  const jeton = (req.url.startsWith(MS2_URL) || apiMs4) && typeof window !== 'undefined'
    ? sessionStorage.getItem('token') ?? localStorage.getItem('token')
    : null;
  return next(jeton ? req.clone({ setHeaders: { Authorization: `Bearer ${jeton}` } }) : req);
};
