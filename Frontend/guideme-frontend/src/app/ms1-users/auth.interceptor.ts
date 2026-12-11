import { HttpInterceptorFn } from '@angular/common/http';
import { MS2_URL } from '../ms2-produit-offreTouristique/api';

/** Ajoute le jeton MS1 aux appels authentifiés via API Gateway. */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const apiMs4 = /^\/api\/(?:missions|offres|invitations|professionnels)(?:\/|\?|$)/.test(req.url);
  const apiMs6 = /^(?:http:\/\/localhost:8080)?\/api\/(?:posts|commentaires)(?:\/|\?|$)/.test(req.url);
  const profilProfessionnel = /^\/api\/utilisateurs\/\d+\/profil-professionnel$/.test(req.url);
  const apiMs3 = /^\/api\/(?:reservations|paiements)(?:\/|\?|$)/.test(req.url);
  const jeton = (req.url.startsWith(MS2_URL) || apiMs4 || apiMs6 || profilProfessionnel || apiMs3) && typeof window !== 'undefined'
    ? sessionStorage.getItem('token') ?? localStorage.getItem('token')
    : null;
  return next(jeton ? req.clone({ setHeaders: { Authorization: `Bearer ${jeton}` } }) : req);
};
