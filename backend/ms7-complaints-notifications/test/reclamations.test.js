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
