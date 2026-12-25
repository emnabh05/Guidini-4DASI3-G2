import express from 'express';
import { CATEGORIES, MAX_PIECES, PRIORITES, STATUTS } from './reclamations.js';

const TAILLE_MAX_PIECE = 5 * 1024 * 1024;
const MODIFIABLES = ['OUVERTE', 'EN_COURS'];

/** Le type est reconnu sur le contenu du fichier : le Content-Type annoncé par le client n'est pas cru. */
function typePiece(c) {
  const commence = (...octets) => octets.every((o, i) => c[i] === o);
  if (commence(0xff, 0xd8, 0xff)) return 'image/jpeg';
  if (commence(0x89, 0x50, 0x4e, 0x47)) return 'image/png';
  if (c.subarray(0, 4).toString() === 'RIFF' && c.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (c.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  return null;
}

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

/** Champs saisis par l'auteur, au dépôt comme à la modification ; `null` si la demande est invalide. */
function saisie(corps) {
  const sujet = texte(corps?.sujet, 3, 150);
  const description = texte(corps?.description, 10, 4000);
  const categorie = corps?.categorie ?? 'AUTRE';
  const priorite = corps?.priorite ?? 'NORMALE';
  const brut = corps?.concerne;
  const concerne = brut == null || brut === '' ? null : texte(brut, 2, 150);
  if (!sujet || !description || !CATEGORIES.includes(categorie) || !PRIORITES.includes(priorite)
      || (brut != null && brut !== '' && !concerne)) return null;
  return { sujet, description, categorie, priorite, concerne };
}
const refusSaisie = (res) => res.status(400).json({
  erreur: 'sujet (3-150), description (10-4000), categorie et priorite valides requis',
  categories: CATEGORIES, priorites: PRIORITES });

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
    const demande = saisie(req.body);
    if (!demande) return refusSaisie(res);
    const { sujet, categorie } = demande;
    if (estAdmin(res)) return res.status(403).json({ erreur: 'Un administrateur ne dépose pas de réclamation.' });

    const creee = await reclamations.creer({ auteurId: res.locals.utilisateurId, auteurRole: res.locals.role,
      ...demande });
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

  /** Réclamation de l'utilisateur courant ; répond et renvoie `null` si elle n'est pas la sienne. */
  async function laSienne(req, res) {
    const id = Number(req.params.id);
    if (!idValide(id)) { res.sendStatus(400); return null; }
    const r = await reclamations.trouver(id);
    if (!r || r.auteurId !== res.locals.utilisateurId) { res.sendStatus(404); return null; }
    return r;
  }

  // Modifier sa réclamation tant qu'elle n'est pas prise en charge.
  router.patch('/:id', async (req, res) => {
    const demande = saisie(req.body);
    if (!demande) return refusSaisie(res);
    const r = await laSienne(req, res);
    if (!r) return;
    const maj = await reclamations.modifier(r.id, demande);
    if (!maj) return res.status(409).json({ erreur: 'La réclamation est déjà prise en charge : elle ne peut plus être modifiée.' });
    res.json(maj);
  });

  // Annuler sa réclamation tant qu'elle n'est pas clôturée.
  router.patch('/:id/annuler', async (req, res) => {
    const r = await laSienne(req, res);
    if (!r) return;
    const annulee = await reclamations.annuler(r.id, res.locals.utilisateurId);
    if (!annulee) return res.status(409).json({ erreur: 'Cette réclamation est déjà clôturée.' });
    const { evenementId, ...corps } = annulee;
    await notifier(await administrateurs.lister(), {
      id: `reclamation:${r.id}:${evenementId}`, type: 'COMPLAINT_ANNULEE', titre: 'Réclamation annulée',
      message: `La réclamation « ${corps.sujet} » a été annulée par son auteur.`, reclamationId: r.id,
    });
    res.json(corps);
  });

  // Pièces jointes : le corps de la requête est le fichier lui-même, son nom est en paramètre.
  router.post('/:id/pieces', express.raw({ type: () => true, limit: TAILLE_MAX_PIECE }), async (req, res) => {
    const r = await laSienne(req, res);
    if (!r) return;
    if (!MODIFIABLES.includes(r.statut)) return res.status(409).json({ erreur: 'Cette réclamation est clôturée.' });
    const nom = texte(req.query.nom, 1, 150);
    const type = Buffer.isBuffer(req.body) ? typePiece(req.body) : null;
    if (!nom || !type) return res.status(400).json({ erreur: 'Fichier JPEG, PNG, WebP ou PDF avec un nom requis.' });
    const piece = await reclamations.ajouterPiece(r.id, { nom, type, contenu: req.body });
    if (!piece) return res.status(409).json({ erreur: `${MAX_PIECES} pièces jointes au maximum.` });
    res.status(201).json(piece);
  });

  router.get('/:id/pieces/:pieceId', async (req, res) => {
    const id = Number(req.params.id);
    const pieceId = Number(req.params.pieceId);
    if (!idValide(id) || !idValide(pieceId)) return res.sendStatus(400);
    const r = await reclamations.trouver(id);
    if (!r || (!estAdmin(res) && r.auteurId !== res.locals.utilisateurId)) return res.sendStatus(404);
    const piece = await reclamations.trouverPiece(id, pieceId);
    if (!piece) return res.sendStatus(404);
    res.set({ 'Content-Type': piece.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(piece.nom)}` });
    res.send(piece.contenu);
  });

  router.delete('/:id/pieces/:pieceId', async (req, res) => {
    const pieceId = Number(req.params.pieceId);
    if (!idValide(pieceId)) return res.sendStatus(400);
    const r = await laSienne(req, res);
    if (!r) return;
    if (!MODIFIABLES.includes(r.statut)) return res.status(409).json({ erreur: 'Cette réclamation est clôturée.' });
    res.sendStatus(await reclamations.supprimerPiece(r.id, pieceId) ? 204 : 404);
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

  router.use((cause, _req, res, next) => {
    if (cause.type === 'entity.too.large') return res.status(413).json({ erreur: 'Fichier trop volumineux (5 Mo au maximum).' });
    next(cause);
  });

  return router;
}
