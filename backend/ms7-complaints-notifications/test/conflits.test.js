import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import jwt from 'jsonwebtoken';
import { creerClientUtilisateursMs1, peutConsulter, verifierAction } from '../src/conflits.js';
import { creerApplication } from '../src/http.js';

const secret = 'secret-de-test-conflits-ms7-uniquement';
const touriste = { id: 5, role: 'TOURISTE' };
const prestataire = { id: 7, role: 'PRESTATAIRE' };
const admin = { id: 2, role: 'ADMIN' };
const tiers = { id: 8, role: 'GUIDE' };
const donnees = { defendeurId: 7, type: 'PRESTATION', referenceType: 'RESERVATION', referenceId: 12,
  objet: 'Prestation contestée', description: 'La prestation fournie ne correspond pas à la réservation.' };

function depotEnMemoire() {
  const lignes = new Map();
  let messageId = 0;
  let evenementId = 0;
  function historiser(ligne, ancienStatut, auteurId) {
    ligne.historique.push({ id: ++evenementId, ancienStatut, nouveauStatut: ligne.conflit.statut, auteurId });
    return evenementId;
  }
  return {
    async creer(data) {
      const doublon = [...lignes.values()].some(({ conflit }) =>
        ['OUVERT', 'EN_MEDIATION'].includes(conflit.statut) &&
        ['plaignantId', 'defendeurId', 'referenceType', 'referenceId'].every(cle => conflit[cle] === data[cle]));
      if (doublon) return { etat: 'doublon' };
      const conflit = { ...data, id: lignes.size + 1, statut: 'OUVERT', decisionAdmin: null };
      const ligne = { conflit, historique: [], messages: [] };
      lignes.set(conflit.id, ligne);
      return { etat: 'ok', conflit, evenementId: historiser(ligne, null, data.plaignantId) };
    },
    async trouver(id, utilisateur) {
      const ligne = lignes.get(id);
      if (!peutConsulter(ligne?.conflit, utilisateur)) return null;
      return { ...ligne.conflit, historique: ligne.historique, messages: ligne.messages };
    },
    async listerParPartie(id, role, page) {
      return [...lignes.values()].reverse().map(l => l.conflit)
        .filter(c => (role !== 'defendeur' && c.plaignantId === id) || (role !== 'plaignant' && c.defendeurId === id))
        .slice(page * 20, (page + 1) * 20);
    },
    async lister({ statut, type, page }) {
      return [...lignes.values()].reverse().map(l => l.conflit)
        .filter(c => (!statut || c.statut === statut) && (!type || c.type === type))
        .slice(page * 20, (page + 1) * 20);
    },
    async ajouterMessage(id, utilisateur, contenu) {
      const ligne = lignes.get(id);
      const etat = verifierAction(ligne?.conflit, utilisateur, 'message');
      if (etat) return { etat };
      const message = { id: ++messageId, auteurId: utilisateur.id, auteurRole: utilisateur.role, contenu };
      ligne.messages.push(message);
      return { etat: 'ok', conflit: ligne.conflit, message };
    },
    async modifier(id, utilisateur, action, demande = {}) {
      const ligne = lignes.get(id);
      const etat = verifierAction(ligne?.conflit, utilisateur, action, demande);
      if (etat) return { etat };
      const ancien = ligne.conflit.statut;
      ligne.conflit.statut = action === 'retirer' ? 'RETIRE' : demande.statut ?? ancien;
      ligne.conflit.decisionAdmin = demande.decisionAdmin ?? ligne.conflit.decisionAdmin;
      return { etat: 'ok', conflit: ligne.conflit,
        evenementId: ancien === ligne.conflit.statut ? null : historiser(ligne, ancien, utilisateur.id) };
    },
  };
}

async function demarrer(t, { panneNotifications = false } = {}) {
  const notifications = [];
  const flux = [];
  const serveur = creerApplication({
    async enregistrer(notification) {
      if (panneNotifications) throw new Error('Panne simulée');
      notifications.push(notification);
      return notification;
    },
  }, secret, { publier(...args) { flux.push(args); } }, {
    conflits: depotEnMemoire(),
    administrateurs: { async lister() { return [2, 2]; } },
    async existeUtilisateur(id) {
      if (id === 99) throw new Error('MS1 indisponible');
      return id === 7;
    },
  }).listen(0, '127.0.0.1');
  await once(serveur, 'listening');
  t.after(() => serveur.close());
  const demander = async (method, chemin, personne, body) => {
    const headers = personne ? {
      Authorization: `Bearer ${jwt.sign(personne, secret, { expiresIn: '2m' })}`,
    } : {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const reponse = await fetch(`http://127.0.0.1:${serveur.address().port}/api/conflits${chemin}`, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: reponse.status, body: await reponse.json() };
  };
  return { demander, notifications, flux };
}

test('conflits : création, identité JWT, erreurs MS1 et doublons', async (t) => {
  const { demander, notifications, flux } = await demarrer(t);
  assert.equal((await demander('POST', '', null, donnees)).status, 401);
  assert.equal((await demander('POST', '', admin, donnees)).status, 403);
  assert.equal((await demander('POST', '', touriste, { ...donnees, defendeurId: 5 })).status, 400);
  assert.equal((await demander('POST', '', touriste, { ...donnees, plaignantId: 8 })).status, 400);
  assert.equal((await demander('POST', '', touriste, { ...donnees, referenceId: null })).status, 400);
  assert.deepEqual(await demander('POST', '', touriste, { ...donnees, defendeurId: 42 }),
    { status: 400, body: { erreur: 'Partie adverse introuvable' } });
  assert.equal((await demander('POST', '', touriste, { ...donnees, defendeurId: 99 })).status, 503);
  const { status, body } = await demander('POST', '', touriste, donnees);
  assert.equal(status, 201);
  assert.equal(body.statut, 'OUVERT');
  assert.equal(body.plaignantId, touriste.id);
  assert.equal((await demander('POST', '', touriste, donnees)).status, 409);
  assert.deepEqual(notifications.map(n => [n.destinataire, n.type, n.resourceType, n.resourceId]),
    [[7, 'CONFLICT_OPENED', 'CONFLIT', body.id], [2, 'CONFLICT_OPENED', 'CONFLIT', body.id]]);
  assert.equal(flux.length, 2);
});

test('conflits : visibilité, messagerie, médiation et décision finale', async (t) => {
  const { demander, notifications } = await demarrer(t);
  await demander('POST', '', touriste, donnees);
  assert.equal((await demander('GET', '/mes-conflits?role=plaignant', touriste)).body.length, 1);
  assert.equal((await demander('GET', '/mes-conflits?role=defendeur', prestataire)).body.length, 1);
  assert.equal((await demander('GET', '/mes-conflits?page=1', prestataire)).body.length, 0);
  assert.equal((await demander('GET', '/mes-conflits', tiers)).body.length, 0);
  assert.equal((await demander('GET', '/1', tiers)).status, 404);
  assert.equal((await demander('GET', '', touriste)).status, 403);
  assert.equal((await demander('GET', '?statut=OUVERT&type=PRESTATION', admin)).body.length, 1);
  assert.equal((await demander('PATCH', '/1', prestataire, { statut: 'EN_MEDIATION' })).status, 403);
  assert.equal((await demander('POST', '/1/messages', tiers, { contenu: 'Bonjour' })).status, 404);
  assert.equal((await demander('POST', '/1/messages', prestataire, { contenu: 'Voici ma réponse.' })).status, 201);
  assert.equal(notifications.at(-1).destinataire, touriste.id);
  assert.equal((await demander('POST', '/1/messages', admin, { contenu: 'Merci pour ces éléments.' })).status, 201);
  assert.deepEqual(notifications.slice(-2).map(n => n.destinataire), [5, 7]);
  assert.equal((await demander('PATCH', '/1', admin, { statut: 'RESOLU', decisionAdmin: 'Accord.' })).status, 409);
  const mediation = await demander('PATCH', '/1', admin, { statut: 'EN_MEDIATION' });
  assert.equal(mediation.status, 200);
  assert.equal(mediation.body.statut, 'EN_MEDIATION');
  assert.equal((await demander('PATCH', '/1', admin, { statut: 'RESOLU' })).status, 400);
  assert.equal((await demander('PATCH', '/1', admin, { decisionAdmin: 'Projet de décision.' })).status, 200);
  const resolution = await demander('PATCH', '/1', admin, { statut: 'RESOLU', decisionAdmin: 'Accord confirmé.' });
  assert.equal(resolution.status, 200);
  assert.equal(resolution.body.statut, 'RESOLU');
  assert.equal((await demander('POST', '/1/messages', prestataire, { contenu: 'Dernier message' })).status, 409);
  assert.equal((await demander('PATCH', '/1/retirer', touriste)).status, 409);
  assert.equal((await demander('PATCH', '/1', admin, { decisionAdmin: 'Autre décision' })).status, 409);
  const suivi = (await demander('GET', '/1', prestataire)).body;
  assert.deepEqual(suivi.messages.map(m => m.auteurId), [7, 2]);
  assert.deepEqual(suivi.historique.map(h => h.nouveauStatut), ['OUVERT', 'EN_MEDIATION', 'RESOLU']);
  assert.deepEqual(notifications.slice(-2).map(n => n.type), ['CONFLICT_RESOLU', 'CONFLICT_RESOLU']);
  assert.match(notifications.at(-1).message, /Accord confirmé/);
  assert.equal(new Set(notifications.map(n => n.id)).size, notifications.length);
});

test('conflits : retrait réservé au plaignant et réouverture de la référence', async (t) => {
  const { demander } = await demarrer(t, { panneNotifications: true });
  assert.equal((await demander('POST', '', touriste, donnees)).status, 201);
  assert.equal((await demander('PATCH', '/1/retirer', prestataire)).status, 403);
  assert.equal((await demander('PATCH', '/1/retirer', tiers)).status, 404);
  const retrait = await demander('PATCH', '/1/retirer', touriste);
  assert.equal(retrait.status, 200);
  assert.equal(retrait.body.statut, 'RETIRE');
  assert.equal((await demander('POST', '', touriste, donnees)).status, 201);
});

test('client MS1 : route publique et distinction 404 / indisponibilité', async (t) => {
  const { createServer } = await import('node:http');
  const chemins = [];
  const serveur = createServer((req, res) => {
    chemins.push(req.url);
    const statut = req.url.endsWith('/7') ? 200 : req.url.endsWith('/8') ? 404 : 500;
    res.writeHead(statut).end();
  }).listen(0, '127.0.0.1');
  await once(serveur, 'listening');
  t.after(() => serveur.close());
  const existe = creerClientUtilisateursMs1(`http://127.0.0.1:${serveur.address().port}`);
  assert.equal(await existe(7), true);
  assert.equal(await existe(8), false);
  await assert.rejects(existe(9), /HTTP 500/);
  assert.deepEqual(chemins, ['/api/utilisateurs/7', '/api/utilisateurs/8', '/api/utilisateurs/9']);
});
