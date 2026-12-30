import { REFERENCES, STATUTS as STATUTS_CONFLIT, TYPES } from './conflits.js';
import { CATEGORIES, MAX_PIECES, PRIORITES, STATUTS as STATUTS_RECLAMATION } from './reclamations.js';

/**
 * Documentation OpenAPI de MS7, servie sur /v3/api-docs comme dans les services Spring et affichée par le portail
 * Swagger de la Gateway. Express ne la génère pas : le test openapi.test.js échoue si une route manque ou n'existe plus.
 */

// --- Types de champs ---
const ref = (nom) => ({ $ref: `#/components/schemas/${nom}` });
const liste = (items) => ({ type: 'array', items });
const entier = { type: 'integer', format: 'int64' };
const date = { type: 'string', format: 'date-time' };
const chaine = { type: 'string' };
const choix = (valeurs) => ({ type: 'string', enum: valeurs });
const texte = (minLength, maxLength, example) => ({ type: 'string', minLength, maxLength, example });
const ouNull = (schema) => ({ ...schema, nullable: true });
const objet = (properties, required) => ({ type: 'object', properties, ...(required ? { required } : {}) });

const json = (schema) => ({ content: { 'application/json': { schema } } });
const corps = (nom, required = true) => ({ required, ...json(ref(nom)) });

// --- Paramètres ---
const chemin = (name, description, schema = entier) => ({ name, in: 'path', required: true, description, schema });
const requete = (name, description, schema, required = false) => ({ name, in: 'query', required, description, schema });
const page = requete('page', 'Numéro de page, à partir de 0.', { type: 'integer', minimum: 0, default: 0 });

// --- Réponses ---
const ok = (description, schema) => ({ description, ...(schema ? json(schema) : {}) });
/** Refus expliqué en JSON : { "erreur": "…" }. */
const refus = (description) => ({ description, ...json(ref('Erreur')) });
/** Refus sans corps JSON (seulement le code et son libellé). */
const simple = (description) => ({ description });

const ECRITURES = ['post', 'put', 'patch', 'delete'];

/** Ajoute à chaque opération les codes produits par l'authentification, communs à toutes les routes. */
function operation(methode, tag, summary, { reponses, ...reste }) {
  const responses = { 401: simple('Jeton absent, invalide ou expiré.'), ...reponses };
  if (ECRITURES.includes(methode)) {
    responses[403] ??= simple('Compte non actif.');
    responses[503] ??= simple('MS1 est indisponible : le statut du compte ne peut pas être vérifié.');
  }
  return { tags: [tag], summary, ...reste, responses };
}

const NOTIFICATIONS = 'Notifications';
const RECLAMATIONS = 'Réclamations';
const CONFLITS = 'Conflits';
const MESSAGERIE = 'Messagerie';

const notifications = {
  '/api/notifications': {
    get: operation('get', NOTIFICATIONS, 'Lister ses notifications (50 par page)', {
      parameters: [page],
      reponses: { 200: ok('Notifications, de la plus récente à la plus ancienne.', liste(ref('Notification'))),
        400: simple('Numéro de page invalide.') } }),
    delete: operation('delete', NOTIFICATIONS, 'Supprimer toutes ses notifications', {
      reponses: { 204: ok('Notifications supprimées.') } }),
  },
  '/api/notifications/unread-count': {
    get: operation('get', NOTIFICATIONS, 'Compter ses notifications non lues', {
      reponses: { 200: ok('Nombre de notifications non lues.', objet({ total: { type: 'integer', example: 3 } })) } }),
  },
  '/api/notifications/stream': {
    get: operation('get', NOTIFICATIONS, 'Recevoir ses notifications en temps réel (SSE)', {
      description: 'La connexion reste ouverte jusqu’à l’expiration du jeton : « Try it out » ne se termine donc pas. '
        + 'Événements envoyés : `notification` et `lecture`.',
      reponses: { 200: { description: 'Flux d’événements.', content: { 'text/event-stream': { schema: chaine } } } } }),
  },
  '/api/notifications/read-all': {
    patch: operation('patch', NOTIFICATIONS, 'Marquer toutes ses notifications comme lues', {
      reponses: { 204: ok('Notifications marquées comme lues.') } }),
  },
  '/api/notifications/{id}/read': {
    patch: operation('patch', NOTIFICATIONS, 'Marquer une notification comme lue', {
      parameters: [chemin('id', 'Identifiant de la notification.', chaine)],
      reponses: { 204: ok('Notification marquée comme lue.'), 404: simple('Notification introuvable.') } }),
  },
  '/api/notifications/{invitationId}/lecture': {
    patch: operation('patch', NOTIFICATIONS, 'Marquer comme lue la notification d’une invitation de mission', {
      parameters: [chemin('invitationId', 'Identifiant de l’invitation (MS4).')],
      reponses: { 204: ok('Notification marquée comme lue.'), 400: simple('Identifiant invalide.'),
        404: simple('Notification introuvable.') } }),
  },
};

const idReclamation = chemin('id', 'Identifiant de la réclamation.');
const introuvable = simple('Réclamation introuvable, ou appartenant à un autre compte.');
const tropGros = refus('Contenu trop volumineux.');

const actionAdmin = (summary, schema, conflit) => ({
  patch: operation('patch', RECLAMATIONS, `${summary} (ADMIN)`, {
    parameters: [idReclamation], requestBody: corps(schema, schema === 'ReponseObligatoire'),
    reponses: { 200: ok('Réclamation mise à jour ; son auteur est notifié.', ref('Reclamation')),
      400: refus('Identifiant ou réponse invalide.'), 403: simple('Réservé aux administrateurs, ou compte non actif.'),
      404: simple('Réclamation introuvable.'), 409: refus(conflit), 413: tropGros } }),
});

const reclamations = {
  '/api/reclamations': {
    post: operation('post', RECLAMATIONS, 'Déposer une réclamation', {
      requestBody: corps('ReclamationRequest'),
      reponses: { 201: ok('Réclamation créée ; les administrateurs sont notifiés.', ref('Reclamation')),
        400: refus('Champ manquant ou invalide.'),
        403: refus('Un administrateur ne dépose pas de réclamation, ou compte non actif.'), 413: tropGros } }),
    get: operation('get', RECLAMATIONS, 'Lister toutes les réclamations (ADMIN, 20 par page)', {
      parameters: [page, requete('statut', 'Filtre par statut.', choix(STATUTS_RECLAMATION))],
      reponses: { 200: ok('Réclamations.', liste(ref('Reclamation'))), 400: refus('Page ou statut invalide.'),
        403: simple('Réservé aux administrateurs.') } }),
  },
  '/api/reclamations/mes-reclamations': {
    get: operation('get', RECLAMATIONS, 'Lister ses réclamations (20 par page)', {
      parameters: [page],
      reponses: { 200: ok('Réclamations du compte connecté.', liste(ref('Reclamation'))),
        400: simple('Numéro de page invalide.') } }),
  },
  '/api/reclamations/{id}': {
    get: operation('get', RECLAMATIONS, 'Consulter une réclamation, son historique et ses pièces jointes', {
      description: 'Accessible à son auteur et aux administrateurs.', parameters: [idReclamation],
      reponses: { 200: ok('Réclamation.', ref('ReclamationDetail')), 400: simple('Identifiant invalide.'), 404: introuvable } }),
    patch: operation('patch', RECLAMATIONS, 'Modifier sa réclamation', {
      description: 'Possible tant que la réclamation est au statut OUVERTE. Tous les champs sont remplacés.',
      parameters: [idReclamation], requestBody: corps('ReclamationRequest'),
      reponses: { 200: ok('Réclamation modifiée.', ref('Reclamation')), 400: refus('Identifiant ou champ invalide.'),
        404: introuvable, 409: refus('La réclamation est déjà prise en charge.'), 413: tropGros } }),
  },
  '/api/reclamations/{id}/annuler': {
    patch: operation('patch', RECLAMATIONS, 'Annuler sa réclamation', {
      parameters: [idReclamation],
      reponses: { 200: ok('Réclamation annulée.', ref('Reclamation')), 400: simple('Identifiant invalide.'),
        404: introuvable, 409: refus('La réclamation est déjà clôturée.') } }),
  },
  '/api/reclamations/{id}/pieces': {
    post: operation('post', RECLAMATIONS, `Joindre un fichier à sa réclamation (${MAX_PIECES} au maximum, 5 Mo chacun)`, {
      description: 'Le corps de la requête est le fichier lui-même. Son type est reconnu sur son contenu.',
      parameters: [idReclamation, requete('nom', 'Nom du fichier.', texte(1, 150, 'facture.pdf'), true)],
      requestBody: { required: true, content: Object.fromEntries(
        ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].map((type) =>
          [type, { schema: { type: 'string', format: 'binary' } }])) },
      reponses: { 201: ok('Pièce jointe ajoutée.', ref('Piece')), 400: refus('Identifiant, nom ou type de fichier invalide.'),
        404: introuvable, 409: refus('Réclamation clôturée ou nombre maximal de pièces atteint.'),
        413: refus('Fichier de plus de 5 Mo.') } }),
  },
  '/api/reclamations/{id}/pieces/{pieceId}': {
    get: operation('get', RECLAMATIONS, 'Télécharger une pièce jointe', {
      parameters: [idReclamation, chemin('pieceId', 'Identifiant de la pièce jointe.')],
      reponses: { 200: { description: 'Fichier.', content: { 'application/octet-stream': { schema: { type: 'string', format: 'binary' } } } },
        400: simple('Identifiant invalide.'), 404: simple('Réclamation ou pièce jointe introuvable.') } }),
    delete: operation('delete', RECLAMATIONS, 'Supprimer une pièce jointe de sa réclamation', {
      parameters: [idReclamation, chemin('pieceId', 'Identifiant de la pièce jointe.')],
      reponses: { 204: ok('Pièce jointe supprimée.'), 400: simple('Identifiant invalide.'),
        404: simple('Réclamation ou pièce jointe introuvable.'), 409: refus('La réclamation est clôturée.') } }),
  },
  '/api/reclamations/{id}/traiter': actionAdmin('Prendre en charge une réclamation', 'ReponseFacultative',
    'La réclamation n’est plus au statut OUVERTE.'),
  '/api/reclamations/{id}/repondre': actionAdmin('Répondre à une réclamation', 'ReponseObligatoire',
    'La réclamation est déjà clôturée.'),
  '/api/reclamations/{id}/resoudre': actionAdmin('Résoudre une réclamation', 'ReponseFacultative',
    'La réclamation est déjà clôturée.'),
  '/api/reclamations/{id}/rejeter': actionAdmin('Rejeter une réclamation, avec un motif', 'ReponseObligatoire',
    'La réclamation est déjà clôturée.'),
};

const idConflit = chemin('id', 'Identifiant du conflit.');
const conflitIntrouvable = refus('Conflit introuvable, ou auquel le compte ne participe pas.');

const conflits = {
  '/api/conflits': {
    post: operation('post', CONFLITS, 'Ouvrir un conflit avec un autre compte', {
      description: 'Le plaignant est le compte du jeton. MS1 est interrogé pour vérifier la partie adverse.',
      requestBody: corps('ConflitRequest'),
      reponses: { 201: ok('Conflit ouvert ; la partie adverse et les administrateurs sont notifiés.', ref('Conflit')),
        400: refus('Champ invalide ou partie adverse introuvable.'),
        403: refus('Un administrateur ne dépose pas de conflit, ou compte non actif.'),
        409: refus('Un conflit actif existe déjà entre ces parties pour cette référence.'),
        503: refus('MS1 est indisponible.') } }),
    get: operation('get', CONFLITS, 'Lister tous les conflits (ADMIN, 20 par page)', {
      parameters: [page, requete('statut', 'Filtre par statut.', choix(STATUTS_CONFLIT)),
        requete('type', 'Filtre par type.', choix(TYPES))],
      reponses: { 200: ok('Conflits.', liste(ref('Conflit'))), 400: refus('Page, statut ou type invalide.'),
        403: refus('Réservé aux administrateurs.') } }),
  },
  '/api/conflits/mes-conflits': {
    get: operation('get', CONFLITS, 'Lister ses conflits (20 par page)', {
      parameters: [page, requete('role', 'Place du compte connecté dans le conflit.', choix(['plaignant', 'defendeur']))],
      reponses: { 200: ok('Conflits du compte connecté.', liste(ref('Conflit'))), 400: refus('Page ou filtre invalide.') } }),
  },
  '/api/conflits/{id}': {
    get: operation('get', CONFLITS, 'Consulter un conflit, ses messages et son historique', {
      description: 'Accessible aux deux parties et aux administrateurs.', parameters: [idConflit],
      reponses: { 200: ok('Conflit.', ref('ConflitDetail')), 400: refus('Identifiant invalide.'), 404: conflitIntrouvable } }),
    patch: operation('patch', CONFLITS, 'Changer le statut ou la décision d’un conflit (ADMIN)', {
      description: 'OUVERT → EN_MEDIATION → RESOLU ou REJETE. Une décision est obligatoire pour résoudre ou rejeter.',
      parameters: [idConflit], requestBody: corps('ConflitDecision'),
      reponses: { 200: ok('Conflit mis à jour ; un changement de statut est notifié aux deux parties.', ref('Conflit')),
        400: refus('Identifiant, statut ou décision invalide.'), 403: refus('Réservé aux administrateurs, ou compte non actif.'),
        404: conflitIntrouvable, 409: refus('Action interdite pour le statut actuel.') } }),
  },
  '/api/conflits/{id}/messages': {
    post: operation('post', CONFLITS, 'Ajouter un message à un conflit', {
      parameters: [idConflit], requestBody: corps('MessageRequest'),
      reponses: { 201: ok('Message ajouté.', ref('Message')), 400: refus('Identifiant ou contenu invalide.'),
        403: refus('Compte non actif.'), 404: conflitIntrouvable, 409: refus('Le conflit est terminé.') } }),
  },
  '/api/conflits/{id}/retirer': {
    patch: operation('patch', CONFLITS, 'Retirer un conflit que l’on a ouvert', {
      parameters: [idConflit],
      reponses: { 200: ok('Conflit retiré ; les deux parties sont notifiées.', ref('Conflit')), 400: refus('Identifiant invalide.'),
        403: refus('Réservé au plaignant, ou compte non actif.'), 404: conflitIntrouvable,
        409: refus('Le conflit est déjà terminé.') } }),
  },
};

const messagerieCommune = {
  403: refus('Messagerie non ouverte à ce compte, ou compte non actif.'),
  502: refus('Le service de messagerie (Stream), MS1 ou MS2 ne répond pas correctement.'),
  503: refus('Messagerie non configurée, ou MS1 indisponible.'),
};

const messagerie = {
  '/api/messagerie/session': {
    post: operation('post', MESSAGERIE, 'Obtenir un jeton Stream d’une heure pour le compte connecté', {
      reponses: { 200: ok('Session de messagerie.', ref('SessionMessagerie')), 404: refus('Compte introuvable.'),
        ...messagerieCommune } }),
  },
  '/api/messagerie/contacts': {
    get: operation('get', MESSAGERIE, 'Lister les comptes à qui l’on peut écrire', {
      reponses: { 200: ok('Contacts.', liste(ref('Contact'))), ...messagerieCommune } }),
  },
  '/api/messagerie/conversations': {
    post: operation('post', MESSAGERIE, 'Ouvrir une conversation', {
      requestBody: corps('ConversationRequest'),
      reponses: { 201: ok('Conversation ouverte.', objet({ id: { type: 'string', example: 'direct-2-5' } })),
        400: refus('Destinataire invalide.'), 404: refus('Destinataire introuvable.'), ...messagerieCommune,
        403: refus('Ce compte ne peut pas écrire au destinataire, ou compte non actif.') } }),
  },
  '/api/messagerie/conversations/{id}/appels': {
    post: operation('post', MESSAGERIE, 'Créer un appel audio ou vidéo dans une conversation', {
      parameters: [chemin('id', 'Identifiant de la conversation.', { type: 'string', example: 'direct-2-5' })],
      requestBody: corps('AppelRequest', false),
      reponses: { 201: ok('Appel créé.', objet({ type: choix(['audio_call', 'default']), id: { type: 'string', format: 'uuid' } })),
        400: refus('Corps JSON invalide.'), 404: refus('Conversation introuvable.'), ...messagerieCommune } }),
  },
};

const champsReclamation = {
  id: entier, auteurId: entier, auteurRole: ouNull(chaine), sujet: chaine, description: chaine,
  categorie: choix(CATEGORIES), priorite: choix(PRIORITES), concerne: ouNull(chaine), statut: choix(STATUTS_RECLAMATION),
  reponse: ouNull(chaine), traiteePar: ouNull(entier), creeLe: date, majLe: date,
};
const champsConflit = {
  id: entier, plaignantId: entier, plaignantRole: chaine, defendeurId: entier, type: choix(TYPES),
  referenceType: ouNull(choix([...REFERENCES, null])), referenceId: ouNull(entier), objet: chaine, description: chaine,
  statut: choix(STATUTS_CONFLIT), decisionAdmin: ouNull(chaine), mediateurId: ouNull(entier), creeLe: date, majLe: date,
};
const champsHistorique = {
  ancienStatut: ouNull(chaine), nouveauStatut: chaine, commentaire: ouNull(chaine), auteurId: entier, creeLe: date,
};

const schemas = {
  Erreur: objet({ erreur: { type: 'string', example: 'Cette réclamation est déjà clôturée.' } }),
  Notification: objet({
    id: chaine, type: { type: 'string', example: 'COMPLAINT_CREATED' }, titre: chaine, message: chaine, creeLe: date,
    lueLe: ouNull(date), invitationId: ouNull(entier), missionId: ouNull(entier), resourceType: ouNull(chaine),
    resourceId: ouNull(entier),
  }),
  ReclamationRequest: objet({
    sujet: texte(3, 150, 'Remboursement non reçu'),
    description: texte(10, 4000, 'Ma réservation est annulée depuis dix jours et je n’ai rien reçu.'),
    categorie: { ...choix(CATEGORIES), default: 'AUTRE' }, priorite: { ...choix(PRIORITES), default: 'NORMALE' },
    concerne: ouNull(texte(2, 150, 'Circuit de Djerba')),
  }, ['sujet', 'description']),
  Reclamation: objet(champsReclamation),
  ReclamationDetail: objet({ ...champsReclamation, historique: liste(objet(champsHistorique)), pieces: liste(ref('Piece')) }),
  Piece: objet({ id: entier, nom: chaine, type: chaine, taille: { type: 'integer', description: 'Taille en octets.' } }),
  ReponseFacultative: objet({ reponse: ouNull(texte(2, 4000, 'Nous étudions votre demande.')) }),
  ReponseObligatoire: objet({ reponse: texte(2, 4000, 'Le remboursement a été envoyé ce matin.') }, ['reponse']),
  ConflitRequest: objet({
    defendeurId: { ...entier, minimum: 1, example: 2, description: 'Compte MS1 de la partie adverse.' }, type: choix(TYPES),
    referenceType: ouNull(choix([...REFERENCES, null])),
    referenceId: ouNull({ ...entier, minimum: 1, description: 'À fournir avec referenceType.' }),
    objet: texte(3, 150, 'Prestation non conforme'), description: texte(10, 4000, 'Le guide n’est pas venu au rendez-vous.'),
  }, ['defendeurId', 'type', 'objet', 'description']),
  ConflitDecision: { ...objet({ statut: choix(['EN_MEDIATION', 'RESOLU', 'REJETE']),
    decisionAdmin: texte(1, 4000, 'Remboursement de 50 %.') }), minProperties: 1 },
  Conflit: objet(champsConflit),
  ConflitDetail: objet({ ...champsConflit, messages: liste(ref('Message')), historique: liste(objet({ id: entier, ...champsHistorique })) }),
  MessageRequest: objet({ contenu: texte(1, 2000, 'Voici mes explications.') }, ['contenu']),
  Message: objet({ id: entier, auteurId: entier, auteurRole: chaine, contenu: chaine, creeLe: date }),
  SessionMessagerie: objet({ cle: { type: 'string', description: 'Clé publique Stream.' },
    utilisateurId: { type: 'string', example: 'u5' }, nom: chaine, jeton: { type: 'string', description: 'Jeton Stream personnel.' } }),
  Contact: objet({ id: entier, nom: chaine, role: chaine }),
  ConversationRequest: objet({ destinataireId: { ...entier, minimum: 1, example: 2 } }, ['destinataireId']),
  AppelRequest: objet({ video: { type: 'boolean', default: false } }),
};

export const documentation = {
  openapi: '3.0.3',
  info: {
    title: 'MS7 - Réclamations, conflits, notifications et messagerie', version: 'v1',
    description: 'Toutes les routes demandent l’access token Keycloak (realm Guidini) : bouton Authorize. '
      + 'L’identité et le rôle sont lus dans ce jeton. À travers la Gateway, un refus 401 a le format `{ status, detail }`.',
  },
  // Serveur relatif : Swagger appelle l'adresse d'où la page est ouverte (la Gateway).
  servers: [{ url: '/' }],
  security: [{ keycloak: [] }],
  tags: [NOTIFICATIONS, RECLAMATIONS, CONFLITS, MESSAGERIE].map((name) => ({ name })),
  paths: { ...notifications, ...reclamations, ...conflits, ...messagerie },
  components: {
    schemas,
    securitySchemes: { keycloak: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT',
      description: 'Access token délivré par Keycloak (sans le préfixe Bearer).' } },
  },
};
