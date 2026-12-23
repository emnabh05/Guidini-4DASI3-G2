import express from 'express';
import { REFERENCES, STATUTS, TYPES } from './conflits.js';

const idValide = (id) => Number.isSafeInteger(id) && id > 0;
const idRoute = (req) => /^\d+$/.test(req.params.id) ? Number(req.params.id) : NaN;
const acteur = (res) => ({ id: res.locals.utilisateurId, role: res.locals.role });
const erreur = (res, code, message) => res.status(code).json({ erreur: message });
const estAdmin = (res) => res.locals.role === 'ADMIN';
const texte = (valeur, min, max) => {
  if (typeof valeur !== 'string') return null;
  const nettoye = valeur.trim();
  return nettoye.length >= min && nettoye.length <= max ? nettoye : null;
};
const pageDemandee = (req) => {
  const valeur = req.query.page ?? '0';
  const page = typeof valeur === 'string' && /^\d+$/.test(valeur) ? Number(valeur) : NaN;
  return Number.isSafeInteger(page) && page <= 100_000 ? page : null;
};

function erreurResultat(res, etat) {
  if (etat === 'introuvable') return erreur(res, 404, 'Conflit introuvable.');
  if (etat === 'interdit') return erreur(res, 403, 'Action réservée au plaignant ou au rôle autorisé.');
  if (etat === 'decisionRequise') return erreur(res, 400, 'Une décision est obligatoire pour résoudre ou rejeter le conflit.');
  if (etat === 'doublon') return erreur(res, 409, 'Un conflit actif existe déjà entre ces parties pour cette référence.');
  return erreur(res, 409, 'Action interdite pour le statut actuel du conflit.');
}

export function creerRoutesConflits(conflits, { existeUtilisateur, notifications, flux, administrateurs }) {
  const router = express.Router();
  router.use(express.json({ limit: '32kb' }));

  async function notifier(destinataires, conflit, evenement, type, titre, message) {
    for (const destinataire of new Set(destinataires)) {
      try {
        const notification = await notifications.enregistrer({
          id: `conflit:${conflit.id}:${evenement}:${destinataire}`, type, titre, message,
          destinataire, missionId: null, invitationId: null, creeLe: new Date().toISOString(),
          resourceType: 'CONFLIT', resourceId: conflit.id,
        });
        if (notification) flux.publier(destinataire, 'notification', notification);
      } catch (cause) {
        console.error('Notification de conflit non enregistrée ou non diffusée :', cause.code || cause.name);
      }
    }
  }

  router.post('/', async (req, res) => {
    const utilisateur = acteur(res);
    if (!utilisateur.role || estAdmin(res)) return erreur(res, 403, 'Ce compte ne peut pas déposer de conflit.');
    const { defendeurId, type, referenceType = null, referenceId = null } = req.body ?? {};
    const objet = texte(req.body?.objet, 3, 150);
    const description = texte(req.body?.description, 10, 4000);
    if (['plaignantId', 'auteurId', 'role', 'plaignantRole'].some(cle => Object.hasOwn(req.body ?? {}, cle))) {
      return erreur(res, 400, 'L’identité du plaignant provient du jeton.');
    }
    if (!idValide(defendeurId) || !TYPES.includes(type) || !objet || !description ||
        ((referenceType !== null || referenceId !== null) && (!REFERENCES.includes(referenceType) || !idValide(referenceId)))) {
      return erreur(res, 400, 'Partie adverse, type, objet, description ou référence invalide.');
    }
    if (defendeurId === utilisateur.id) return erreur(res, 400, 'Vous ne pouvez pas vous désigner comme partie adverse.');
    try {
      if (!await existeUtilisateur(defendeurId, req.get('Authorization'))) return erreur(res, 400, 'Partie adverse introuvable');
    } catch {
      return erreur(res, 503, 'MS1 est indisponible. Impossible de vérifier la partie adverse.');
    }
    const resultat = await conflits.creer({
      plaignantId: utilisateur.id, plaignantRole: utilisateur.role, defendeurId, type, referenceType, referenceId, objet, description,
    });
    if (resultat.etat !== 'ok') return erreurResultat(res, resultat.etat);
    const { conflit, evenementId } = resultat;
    const destinataires = [defendeurId];
    try {
      destinataires.push(...await administrateurs.lister());
    } catch (cause) {
      console.error('Administrateurs du conflit non chargés :', cause.code || cause.name);
    }
    await notifier(destinataires, conflit, `statut:${evenementId}`, 'CONFLICT_OPENED',
      'Nouveau conflit', `Un conflit a été ouvert pour « ${objet} ».`);
    res.status(201).location(`/api/conflits/${conflit.id}`).json(conflit);
  });

  router.get('/mes-conflits', async (req, res) => {
    const page = pageDemandee(req);
    const { role } = req.query;
    if (page === null || (role !== undefined && !['plaignant', 'defendeur'].includes(role))) {
      return erreur(res, 400, 'Page ou filtre de partie invalide.');
    }
    res.json(await conflits.listerParPartie(acteur(res).id, role, page));
  });

  router.get('/', async (req, res) => {
    if (!estAdmin(res)) return erreur(res, 403, 'Accès réservé aux administrateurs.');
    const page = pageDemandee(req);
    const { statut, type } = req.query;
    if (page === null || (statut !== undefined && !STATUTS.includes(statut)) || (type !== undefined && !TYPES.includes(type))) {
      return erreur(res, 400, 'Page, statut ou type invalide.');
    }
    res.json(await conflits.lister({ statut, type, page }));
  });

  router.get('/:id', async (req, res) => {
    const id = idRoute(req);
    if (!idValide(id)) return erreur(res, 400, 'Identifiant du conflit invalide.');
    const conflit = await conflits.trouver(id, acteur(res));
    if (!conflit) return erreurResultat(res, 'introuvable');
    res.json(conflit);
  });

  router.post('/:id/messages', async (req, res) => {
    const id = idRoute(req);
    const contenu = texte(req.body?.contenu, 1, 2000);
    if (!idValide(id) || !contenu) return erreur(res, 400, 'Identifiant ou contenu du message invalide.');
    if (['auteurId', 'role', 'auteurRole', 'plaignantId'].some(cle => Object.hasOwn(req.body ?? {}, cle))) {
      return erreur(res, 400, 'L’identité de l’auteur provient du jeton.');
    }
    const utilisateur = acteur(res);
    const resultat = await conflits.ajouterMessage(id, utilisateur, contenu);
    if (resultat.etat !== 'ok') return erreurResultat(res, resultat.etat);
    const { conflit, message } = resultat;
    const parties = [conflit.plaignantId, conflit.defendeurId];
    await notifier(estAdmin(res) ? parties : parties.filter(partie => partie !== utilisateur.id),
      conflit, `message:${message.id}`, 'CONFLICT_MESSAGE', 'Nouveau message',
      `Un message a été ajouté au conflit « ${conflit.objet} ».`);
    res.status(201).json(message);
  });

  async function modifier(req, res, action, demande) {
    const id = idRoute(req);
    if (!idValide(id)) return erreur(res, 400, 'Identifiant du conflit invalide.');
    const resultat = await conflits.modifier(id, acteur(res), action, demande);
    if (resultat.etat !== 'ok') return erreurResultat(res, resultat.etat);
    const { conflit, evenementId } = resultat;
    if (evenementId != null) {
      const decision = conflit.decisionAdmin ? ` Décision : ${conflit.decisionAdmin}` : '';
      await notifier([conflit.plaignantId, conflit.defendeurId], conflit, `statut:${evenementId}`,
        `CONFLICT_${conflit.statut}`, 'Statut du conflit mis à jour',
        `Le conflit « ${conflit.objet} » est passé à ${conflit.statut}.${decision}`);
    }
    res.json(conflit);
  }

  router.patch('/:id/retirer', (req, res) => modifier(req, res, 'retirer'));

  router.patch('/:id', (req, res) => {
    if (!estAdmin(res)) return erreur(res, 403, 'Accès réservé aux administrateurs.');
    const { statut, decisionAdmin } = req.body ?? {};
    const decision = texte(decisionAdmin, 1, 4000);
    if ((statut === undefined && decisionAdmin === undefined) ||
        (statut !== undefined && !STATUTS.includes(statut)) || (decisionAdmin !== undefined && !decision)) {
      return erreur(res, 400, 'Statut ou décision invalide.');
    }
    return modifier(req, res, 'administrer', { statut, decisionAdmin: decision });
  });

  router.use((cause, _req, res, next) => {
    if (cause.type === 'entity.parse.failed' || cause.type === 'entity.too.large') {
      return erreur(res, 400, 'Corps JSON invalide ou trop volumineux.');
    }
    if (res.headersSent) return next(cause);
    console.error('Erreur dans les conflits MS7 :', cause.code || cause.name);
    return erreur(res, 500, 'Impossible de traiter le conflit.');
  });
  return router;
}
