import express from 'express';
import { creerRoutesMessagerie } from './routes-messagerie.js';
import { creerRoutesReclamations } from './routes-reclamations.js';
import { creerRoutesConflits } from './routes-conflits.js';
import { creerMesures } from './mesures.js';
import { documentation } from './openapi.js';
import { creerFluxNotifications } from './sse.js';

const ROLES = ['TOURISTE', 'PRESTATAIRE', 'ADMIN'];

/**
 * Vérifie l'access token Keycloak (via `verificateur`) et expose l'identité (id = claim guidini_id, rôle, expiration)
 * dans res.locals. Aucune identité n'est lue dans un en-tête fourni par le client. Pour les écritures, le statut du
 * compte est contrôlé auprès de MS1 si `statutCompte` est fourni (compte suspendu avec un token encore valide).
 */
export function authentifier(verificateur, { roles = ROLES, erreurJson = false, statutCompte } = {}) {
  return async (req, res, next) => {
    const refuser = (code, message) => erreurJson
      ? res.status(code).json({ erreur: message }) : res.sendStatus(code);
    const token = /^Bearer (\S+)$/i.exec(req.get('Authorization') || '')?.[1];
    if (!token) return refuser(401, 'Jeton absent ou invalide.');
    let identite;
    try {
      identite = await verificateur(token);
    } catch {
      return refuser(401, 'Jeton absent ou invalide.');
    }
    if (statutCompte && !['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      try {
        if (await statutCompte(token, identite) !== 'ACTIF') return refuser(403, 'Compte non actif.');
      } catch {
        return refuser(503, 'Vérification du compte impossible, réessayez plus tard.');
      }
    }
    res.locals.utilisateurId = identite.utilisateurId;
    res.locals.role = roles.includes(identite.role) ? identite.role : null;
    res.locals.expiration = identite.expiration;
    next();
  };
}

export function creerApplication(notifications, verificateur, flux = creerFluxNotifications(),
  { reclamations, conflits, messagerie, existeUtilisateur, statutCompte, administrateurs = { async lister() { return []; } } } = {}) {
  const app = express();
  app.disable('x-powered-by');
  const mesures = creerMesures();
  app.get('/metrics', mesures.exposer);
  app.use(mesures.mesurer);
  app.get('/health', (_req, res) => res.json({ status: 'UP' }));
  app.get('/v3/api-docs', (_req, res) => res.json(documentation));

  const auth = authentifier(verificateur, { statutCompte });
  app.use('/api/notifications', auth);
  if (reclamations) {
    app.use('/api/reclamations', auth, creerRoutesReclamations(reclamations, { notifications, flux, administrateurs }));
  }
  if (conflits) {
    app.use('/api/conflits', authentifier(verificateur, { roles: [...ROLES, 'GUIDE', 'CHAUFFEUR'], erreurJson: true, statutCompte }),
      creerRoutesConflits(conflits, { existeUtilisateur, notifications, flux, administrateurs }));
  }

  if (messagerie) {
    app.use('/api/messagerie', authentifier(verificateur, { roles: [...ROLES, 'GUIDE', 'CHAUFFEUR'], erreurJson: true, statutCompte }),
      creerRoutesMessagerie(messagerie.stream, messagerie.annuaire));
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
