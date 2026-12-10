import express from 'express';
import { CATEGORIES, STATUTS } from './reclamations.js';

const idValide = (id) => Number.isSafeInteger(id) && id > 0;
const texte = (valeur, min, max) => {
  if (typeof valeur !== 'string') return null;
  const t = valeur.trim();
  return t.length >= min && t.length <= max ? t : null;
};
const page = (req) => {
  const p = Number(req.query.page ?? 0);
  return Number.isSafeInteger(p) && p >= 0 && p <= 100_000 ? p : null;
};

// Actions de l'administrateur : statuts de départ autorisés, statut d'arrivée, texte requis ou non.
const ACTIONS = {
  traiter: { depuis: ['OUVERTE'], vers: 'EN_COURS', texte: 'facultatif',
    titre: 'Réclamation prise en charge', message: (s) => `Votre réclamation « ${s} » est en cours de traitement.` },
  repondre: { depuis: ['OUVERTE', 'EN_COURS'], vers: 'EN_COURS', texte: 'obligatoire',
    titre: 'Réponse à votre réclamation', message: (s) => `L’administrateur a répondu à votre réclamation « ${s} ».` },
  resoudre: { depuis: ['OUVERTE', 'EN_COURS'], vers: 'RESOLUE', texte: 'facultatif',
    titre: 'Réclamation résolue', message: (s) => `Votre réclamation « ${s} » a été résolue.` },
  rejeter: { depuis: ['OUVERTE', 'EN_COURS'], vers: 'REJETEE', texte: 'obligatoire',
    titre: 'Réclamation rejetée', message: (s) => `Votre réclamation « ${s} » a été rejetée.` },
};

const estAdmin = (res) => res.locals.role === 'ADMIN';

/**
 * Routes /api/reclamations. L'identité (id, rôle) vient du JWT de MS1, déjà vérifié par `authentifier`.
 * Chaque changement est notifié (table des notifications + SSE) ; un échec de notification n'annule pas l'action.
 */
export function creerRoutesReclamations(reclamations, { notifications, flux, administrateurs }) {
  const router = express.Router();
  router.use(express.json({ limit: '32kb' }));

  async function notifier(destinataires, { id, type, titre, message, reclamationId }) {
    for (const destinataire of destinataires) {
      try {
        const creee = await notifications?.enregistrer({
          id: destinataires.length > 1 ? `${id}:${destinataire}` : id, type, titre, message,
          missionId: null, invitationId: null, destinataire, creeLe: new Date().toISOString(),
          resourceType: 'RECLAMATION', resourceId: reclamationId,
        });
        if (creee) flux?.publier(destinataire, 'notification', creee);
      } catch (erreur) {
        console.error('Notification de réclamation non enregistrée :', erreur.code || erreur.name);
      }
    }
  }

  // Créer une réclamation (touriste ou prestataire).
  router.post('/', async (req, res) => {
    const sujet = texte(req.body?.sujet, 3, 150);
    const description = texte(req.body?.description, 10, 4000);
    const categorie = req.body?.categorie ?? 'AUTRE';
    if (!sujet || !description || !CATEGORIES.includes(categorie)) {
      return res.status(400).json({ erreur: 'sujet (3-150), description (10-4000) et categorie valide requis',
        categories: CATEGORIES });
    }
    if (estAdmin(res)) return res.status(403).json({ erreur: 'Un administrateur ne dépose pas de réclamation.' });

    const creee = await reclamations.creer({ auteurId: res.locals.utilisateurId, auteurRole: res.locals.role,
      sujet, description, categorie });
    const { evenementId, ...corps } = creee;
    await notifier(await administrateurs.lister(), {
      id: `reclamation:${creee.id}:${evenementId}`, type: 'COMPLAINT_CREATED', titre: 'Nouvelle réclamation',
      message: `Nouvelle réclamation « ${sujet} » (${categorie}).`, reclamationId: creee.id,
    });
    res.status(201).location(`/api/reclamations/${creee.id}`).json(corps);
  });

  // Consulter ses propres réclamations.
  router.get('/mes-reclamations', async (req, res) => {
    const p = page(req);
    if (p === null) return res.sendStatus(400);
    res.json(await reclamations.listerParAuteur(res.locals.utilisateurId, p));
  });

  // Consulter toutes les réclamations (administrateur), filtre facultatif ?statut=.
  router.get('/', async (req, res) => {
    if (!estAdmin(res)) return res.sendStatus(403);
    const p = page(req);
    const statut = req.query.statut;
    if (p === null || (statut !== undefined && !STATUTS.includes(statut))) {
      return res.status(400).json({ erreur: 'page ou statut invalide', statuts: STATUTS });
    }
    res.json(await reclamations.lister({ statut, page: p }));
  });

  // Suivre le statut d'une réclamation (son auteur ou un administrateur), avec l'historique.
  router.get('/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!idValide(id)) return res.sendStatus(400);
    const r = await reclamations.trouver(id);
    if (!r || (!estAdmin(res) && r.auteurId !== res.locals.utilisateurId)) return res.sendStatus(404);
    res.json(r);
  });

  // Traiter, répondre, résoudre ou rejeter (administrateur).
  for (const [nom, action] of Object.entries(ACTIONS)) {
    router.patch(`/:id/${nom}`, async (req, res) => {
      if (!estAdmin(res)) return res.sendStatus(403);
      const id = Number(req.params.id);
      if (!idValide(id)) return res.sendStatus(400);
      const brut = req.body?.reponse;
      const reponse = brut == null || brut === '' ? null : texte(brut, 2, 4000);
      if ((brut != null && brut !== '' && !reponse) || (action.texte === 'obligatoire' && !reponse)) {
        return res.status(400).json({ erreur: `reponse (2-4000 caractères) ${action.texte === 'obligatoire' ? 'obligatoire' : 'invalide'}` });
      }

      const resultat = await reclamations.changerStatut(id, { depuis: action.depuis, vers: action.vers, reponse,
        adminId: res.locals.utilisateurId });
      if (resultat.etat === 'introuvable') return res.sendStatus(404);
      if (resultat.etat === 'conflit') {
        return res.status(409).json({ erreur: `Action « ${nom} » impossible depuis le statut ${resultat.statut}.` });
      }

      const { evenementId, ...corps } = resultat.reclamation;
      let message = action.message(corps.sujet);
      if (reponse) message += ` ${nom === 'rejeter' ? 'Motif' : 'Réponse'} : ${reponse}`;
      await notifier([corps.auteurId], {
        id: `reclamation:${id}:${evenementId}`, type: `COMPLAINT_${action.vers}`, titre: action.titre, message,
        reclamationId: id,
      });
      res.json(corps);
    });
  }

  return router;
}
