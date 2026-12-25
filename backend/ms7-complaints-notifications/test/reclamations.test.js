import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { creerEmetteur } from './emetteur.js';
import { creerApplication } from '../src/http.js';


function depotEnMemoire() {
  const lignes = new Map();
  let suivant = 1;
  let evenement = 1;
  return {
    async creer(r) {
      const ligne = { id: suivant++, ...r, statut: 'OUVERTE', reponse: null, traiteePar: null,
        creeLe: new Date().toISOString(), historique: [{ ancienStatut: null, nouveauStatut: 'OUVERTE' }] };
      lignes.set(ligne.id, ligne);
      const { historique, ...corps } = ligne;
      return { ...corps, evenementId: evenement++ };
    },
    async modifier(id, champs) {
      const l = lignes.get(id);
      return l.statut === 'OUVERTE' ? Object.assign(l, champs) : null;
    },
    async annuler(id) {
      const l = lignes.get(id);
      if (!['OUVERTE', 'EN_COURS'].includes(l.statut)) return null;
      l.statut = 'ANNULEE';
      return { ...l, evenementId: evenement++ };
    },
    async ajouterPiece(id, p) {
      const l = lignes.get(id);
      l.pieces ??= [];
      if (l.pieces.length >= 3) return null;
      const piece = { id: l.pieces.length + 1, ...p };
      l.pieces.push(piece);
      return { id: piece.id, nom: p.nom, type: p.type, taille: p.contenu.length };
    },
    async trouverPiece(id, pieceId) { return lignes.get(id)?.pieces?.find((p) => p.id === pieceId) ?? null; },
    async supprimerPiece(id, pieceId) {
      const l = lignes.get(id);
      const avant = l.pieces?.length ?? 0;
      l.pieces = (l.pieces ?? []).filter((p) => p.id !== pieceId);
      return l.pieces.length < avant;
    },
    async listerParAuteur(auteurId) { return [...lignes.values()].filter((l) => l.auteurId === auteurId); },
    async lister({ statut }) { return [...lignes.values()].filter((l) => !statut || l.statut === statut); },
    async trouver(id) { return lignes.get(id) ?? null; },
    async changerStatut(id, { depuis, vers, reponse, adminId }) {
      const l = lignes.get(id);
      if (!l) return { etat: 'introuvable' };
      if (!depuis.includes(l.statut)) return { etat: 'conflit', statut: l.statut };
      l.historique.push({ ancienStatut: l.statut, nouveauStatut: vers, commentaire: reponse });
      Object.assign(l, { statut: vers, reponse: reponse ?? l.reponse, traiteePar: adminId });
      const { historique, ...corps } = l;
      return { etat: 'ok', reclamation: { ...corps, evenementId: evenement++ } };
    },
  };
}

test('cycle complet d’une réclamation : création, suivi, traitement et notifications', async () => {
  const emetteur = await creerEmetteur();
  const recues = [];
  const notifications = { async enregistrer(n) { recues.push(n); return n; } };
  const serveur = creerApplication(notifications, emetteur.verificateur, undefined, {
    reclamations: depotEnMemoire(), administrateurs: { async lister() { return [2]; } },
  }).listen(0);
  await once(serveur, 'listening');
  const base = `http://127.0.0.1:${serveur.address().port}/api/reclamations`;
  const jetons = new Map();
  for (const [id, role] of [[5, 'TOURISTE'], [6, 'TOURISTE'], [2, 'ADMIN']]) jetons.set(`${id}:${role}`, await emetteur.jeton({ id, role }));
  const jeton = (id, role) => jetons.get(`${id}:${role}`) ?? 'jeton-inconnu';
  const appeler = (chemin, { id, role, method = 'GET', body } = {}) => fetch(base + chemin, {
    method,
    headers: { ...(id ? { Authorization: `Bearer ${jeton(id, role)}` } : {}), 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const touriste = { id: 5, role: 'TOURISTE' };
  const autre = { id: 6, role: 'TOURISTE' };
  const admin = { id: 2, role: 'ADMIN' };

  try {
    assert.equal((await appeler('/mes-reclamations')).status, 401);
    assert.equal((await appeler('', { ...touriste, method: 'POST', body: { sujet: 'x' } })).status, 400);

    const creation = await appeler('', { ...touriste, method: 'POST',
      body: { sujet: 'Remboursement', description: 'Activité annulée sans remboursement.', categorie: 'PAIEMENT' } });
    assert.equal(creation.status, 201);
    const r = await creation.json();
    assert.equal(r.statut, 'OUVERTE');
    assert.equal(r.auteurId, 5);
    assert.equal(r.evenementId, undefined);
    assert.equal(recues.at(-1).destinataire, 2);
    assert.equal(recues.at(-1).type, 'COMPLAINT_CREATED');

    assert.equal((await (await appeler('/mes-reclamations', touriste)).json()).length, 1);
    assert.equal((await (await appeler('/mes-reclamations', autre)).json()).length, 0);
    assert.equal((await appeler(`/${r.id}`, autre)).status, 404);
    assert.equal((await appeler('', touriste)).status, 403);
    assert.equal((await (await appeler('?statut=OUVERTE', admin)).json()).length, 1);
    assert.equal((await appeler('?statut=INCONNU', admin)).status, 400);

    assert.equal((await appeler(`/${r.id}/traiter`, { ...touriste, method: 'PATCH' })).status, 403);
    assert.equal((await appeler(`/${r.id}/traiter`, { ...admin, method: 'PATCH' })).status, 200);
    assert.equal((await appeler(`/${r.id}/repondre`, { ...admin, method: 'PATCH', body: {} })).status, 400);
    const reponse = await appeler(`/${r.id}/repondre`, { ...admin, method: 'PATCH', body: { reponse: 'Nous vérifions.' } });
    assert.equal((await reponse.json()).reponse, 'Nous vérifions.');
    assert.equal((await appeler(`/${r.id}/resoudre`, { ...admin, method: 'PATCH' })).status, 200);
    assert.equal((await appeler(`/${r.id}/rejeter`, { ...admin, method: 'PATCH', body: { reponse: 'Trop tard' } })).status, 409);
    assert.equal((await appeler('/999/resoudre', { ...admin, method: 'PATCH' })).status, 404);

    const suivi = await (await appeler(`/${r.id}`, touriste)).json();
    assert.equal(suivi.statut, 'RESOLUE');
    assert.deepEqual(suivi.historique.map((h) => h.nouveauStatut), ['OUVERTE', 'EN_COURS', 'EN_COURS', 'RESOLUE']);
    assert.deepEqual(recues.slice(1).map((n) => [n.destinataire, n.type]),
      [[5, 'COMPLAINT_EN_COURS'], [5, 'COMPLAINT_EN_COURS'], [5, 'COMPLAINT_RESOLUE']]);
    assert.equal(new Set(recues.map((n) => n.id)).size, recues.length);
  } finally {
    serveur.close();
  }
});

test('auteur : priorité, modification, pièces jointes et annulation', async () => {
  const emetteur = await creerEmetteur();
  const serveur = creerApplication({ async enregistrer(n) { return n; } }, emetteur.verificateur, undefined, {
    reclamations: depotEnMemoire(), administrateurs: { async lister() { return [2]; } },
  }).listen(0);
  await once(serveur, 'listening');
  const base = `http://127.0.0.1:${serveur.address().port}/api/reclamations`;
  const auteur = await emetteur.jeton({ id: 5, role: 'TOURISTE' });
  const autre = await emetteur.jeton({ id: 6, role: 'TOURISTE' });
  const appeler = (chemin, { jeton = auteur, method = 'GET', body, type = 'application/json' } = {}) =>
    fetch(base + chemin, { method, body, headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': type } });
  const demande = { sujet: 'Guide absent', description: 'Le guide n’est pas venu.', priorite: 'HAUTE', concerne: 'Balade' };

  try {
    const r = await (await appeler('', { method: 'POST', body: JSON.stringify(demande) })).json();
    assert.equal(r.priorite, 'HAUTE');
    assert.equal((await appeler('', { method: 'POST', body: JSON.stringify({ ...demande, priorite: 'X' }) })).status, 400);

    const modifier = (jeton) => appeler(`/${r.id}`, { jeton, method: 'PATCH', body: JSON.stringify({ ...demande, sujet: 'Guide en retard' }) });
    assert.equal((await modifier(autre)).status, 404);
    assert.equal((await (await modifier()).json()).sujet, 'Guide en retard');

    const envoyer = (contenu, jeton) => appeler(`/${r.id}/pieces?nom=preuve.pdf`, { jeton, method: 'POST', body: contenu, type: 'application/pdf' });
    assert.equal((await envoyer(Buffer.from('<script></script>'))).status, 400);
    assert.equal((await envoyer(Buffer.from('%PDF-1.4'), autre)).status, 404);
    assert.equal((await envoyer(Buffer.alloc(6 * 1024 * 1024))).status, 413);
    const piece = await (await envoyer(Buffer.from('%PDF-1.4'))).json();
    assert.equal(piece.type, 'application/pdf');
    assert.equal((await appeler(`/${r.id}/pieces/${piece.id}`, { jeton: autre })).status, 404);
    const fichier = await appeler(`/${r.id}/pieces/${piece.id}`);
    assert.match(fichier.headers.get('content-disposition'), /^attachment/);
    assert.equal(await fichier.text(), '%PDF-1.4');
    assert.equal((await appeler(`/${r.id}/pieces/${piece.id}`, { method: 'DELETE' })).status, 204);

    assert.equal((await appeler(`/${r.id}/annuler`, { jeton: autre, method: 'PATCH' })).status, 404);
    assert.equal((await (await appeler(`/${r.id}/annuler`, { method: 'PATCH' })).json()).statut, 'ANNULEE');
    assert.equal((await appeler(`/${r.id}/annuler`, { method: 'PATCH' })).status, 409);
    assert.equal((await modifier()).status, 409);
    assert.equal((await envoyer(Buffer.from('%PDF-1.4'))).status, 409);
  } finally {
    serveur.close();
  }
});
