import express from 'express';
import jwt from 'jsonwebtoken';
import { creerRoutesReclamations } from './routes-reclamations.js';
import { creerRoutesConflits } from './routes-conflits.js';
import { creerFluxNotifications } from './sse.js';

const ROLES = ['TOURISTE', 'PRESTATAIRE', 'ADMIN'];

/** Vérifie le JWT émis par MS1 et expose l'identité (id, rôle, expiration) dans res.locals. */
export function authentifier(secret, { roles = ROLES, erreurJson = false } = {}) {
  return (req, res, next) => {
    const nonAutorise = () => erreurJson
      ? res.status(401).json({ erreur: 'Jeton MS1 absent ou invalide.' }) : res.sendStatus(401);
    const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '')?.[1];
    try {
      const claims = jwt.verify(token, secret, { algorithms: ['HS256', 'HS384', 'HS512'] });
      if (!Number.isSafeInteger(claims.id) || claims.id <= 0 || !Number.isFinite(claims.exp)) {
        return nonAutorise();
      }
      res.locals.utilisateurId = claims.id;
      res.locals.role = roles.includes(claims.role) ? claims.role : null;
      res.locals.expiration = claims.exp * 1000;
    } catch {
      return nonAutorise();
    }
    next();
  };
}

export function creerApplication(notifications, secret, flux = creerFluxNotifications(),
  { reclamations, conflits, existeUtilisateur, administrateurs = { async lister() { return []; } } } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.get('/health', (_req, res) => res.json({ status: 'UP' }));

  const auth = authentifier(secret);
  app.use('/api/notifications', auth);
  if (reclamations) {
    app.use('/api/reclamations', auth, creerRoutesReclamations(reclamations, { notifications, flux, administrateurs }));
  }
  if (conflits) {
    app.use('/api/conflits', authentifier(secret, { roles: [...ROLES, 'GUIDE', 'CHAUFFEUR'], erreurJson: true }),
      creerRoutesConflits(conflits, { existeUtilisateur, notifications, flux, administrateurs }));
  }

  app.get('/api/notifications', async (req, res) => {
    const page = Number(req.query.page ?? 0);
    if (!Number.isSafeInteger(page) || page < 0 || !Number.isSafeInteger(page * 50)) {
      return res.sendStatus(400);
    }
    res.json(await notifications.lister(res.locals.utilisateurId, page));
  });

  app.patch('/api/notifications/:invitationId/lecture', async (req, res) => {
    const id = Number(req.params.invitationId);
    if (!Number.isSafeInteger(id) || id <= 0) return res.sendStatus(400);
    const lue = await notifications.marquerLue(id, res.locals.utilisateurId, true);
    if (lue) flux.publier(res.locals.utilisateurId, 'lecture', {});
    res.sendStatus(lue ? 204 : 404);
  });

  app.get('/api/notifications/unread-count', async (_req, res) => {
    res.json({ total: await notifications.nonLues(res.locals.utilisateurId) });
  });

  app.get('/api/notifications/stream', (_req, res) => {
    flux.connecter(res.locals.utilisateurId, res.locals.expiration, res);
  });

  app.patch('/api/notifications/read-all', async (_req, res) => {
    await notifications.toutMarquerLu(res.locals.utilisateurId);
    flux.publier(res.locals.utilisateurId, 'lecture', {});
    res.sendStatus(204);
  });

  app.delete('/api/notifications', async (_req, res) => {
    await notifications.toutSupprimer(res.locals.utilisateurId);
    flux.publier(res.locals.utilisateurId, 'lecture', {});
    res.sendStatus(204);
  });

  app.patch('/api/notifications/:id/read', async (req, res) => {
    const lue = await notifications.marquerLue(req.params.id, res.locals.utilisateurId);
    if (lue) flux.publier(res.locals.utilisateurId, 'lecture', {});
    res.sendStatus(lue ? 204 : 404);
  });

  app.use((erreur, _req, res, _next) => {
    console.error('Erreur dans l’API de MS7 :', erreur.code || erreur.name);
    res.sendStatus(500);
  });

  return app;
}
