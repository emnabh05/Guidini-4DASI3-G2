import express from 'express';
import { idConversation, idStream, participants, peutOuvrir } from './messagerie.js';

const erreur = (res, code, message) => res.status(code).json({ erreur: message });

/** Routes /api/messagerie. L'identité vient du jeton Keycloak ; `stream` vaut null si les clés sont absentes. */
export function creerRoutesMessagerie(stream, annuaire) {
  const router = express.Router();
  router.use(express.json({ limit: '4kb' }));
  router.use((_req, res, next) => {
    if (!stream) return erreur(res, 503, 'La messagerie n’est pas configurée.');
    if (!res.locals.role) return erreur(res, 403, 'La messagerie n’est pas ouverte à ce compte.');
    next();
  });
  const moi = (res) => ({ id: res.locals.utilisateurId, role: res.locals.role });

  /** Jeton Stream de l'utilisateur connecté, à redemander quand il expire. */
  router.post('/session', async (req, res) => {
    const profil = await annuaire.trouver(moi(res).id, req.get('Authorization'));
    if (!profil) return erreur(res, 404, 'Compte introuvable.');
    await stream.pret();
    await stream.enregistrer([{ ...profil, role: moi(res).role }]);
    res.set('Cache-Control', 'no-store').json({
      cle: stream.cle, utilisateurId: idStream(profil.id), nom: profil.nom, jeton: await stream.jeton(profil.id),
    });
  });

  router.get('/contacts', async (req, res) => {
    res.json(await annuaire.lister(moi(res), req.get('Authorization')));
  });

  router.post('/conversations', async (req, res) => {
    const auteur = moi(res);
    const { destinataireId } = req.body ?? {};
    if (!Number.isSafeInteger(destinataireId) || destinataireId <= 0 || destinataireId === auteur.id) {
      return erreur(res, 400, 'Destinataire invalide.');
    }
    const autorisation = req.get('Authorization');
    const [profil, destinataire] = await Promise.all([
      annuaire.trouver(auteur.id, autorisation), annuaire.trouver(destinataireId, autorisation)]);
    if (!profil || !destinataire || destinataire.statut !== 'ACTIF') return erreur(res, 404, 'Destinataire introuvable.');
    await stream.pret();
    const id = idConversation(auteur.id, destinataireId);
    if (!peutOuvrir(auteur, destinataire) && !await stream.conversationExiste(id)) {
      return erreur(res, 403, 'Vous ne pouvez pas écrire à ce compte.');
    }
    await stream.enregistrer([{ ...profil, role: auteur.role }, destinataire]);
    await stream.ouvrirConversation(auteur.id, destinataireId);
    res.status(201).json({ id });
  });

  /** Un appel n'est possible qu'entre les deux membres d'une conversation existante. */
  router.post('/conversations/:id/appels', async (req, res) => {
    const auteur = moi(res);
    const membres = participants(req.params.id);
    if (!membres?.includes(auteur.id)) return erreur(res, 404, 'Conversation introuvable.');
    await stream.pret();
    if (!await stream.conversationExiste(req.params.id)) return erreur(res, 404, 'Conversation introuvable.');
    const destinataireId = membres.find((m) => m !== auteur.id);
    res.status(201).json(await stream.creerAppel(auteur.id, destinataireId, req.body?.video === true));
  });

  router.use((cause, _req, res, next) => {
    if (cause.type === 'entity.parse.failed' || cause.type === 'entity.too.large') return erreur(res, 400, 'Corps JSON invalide.');
    if (res.headersSent) return next(cause);
    console.error('Erreur dans la messagerie MS7 :', cause.code || cause.name);
    return erreur(res, 502, 'La messagerie est momentanément indisponible.');
  });
  return router;
}
