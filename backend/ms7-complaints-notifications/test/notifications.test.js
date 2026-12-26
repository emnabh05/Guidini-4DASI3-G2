import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { creerEmetteur } from './emetteur.js';
import { traiterMessage } from '../src/consumer.js';
import { creerApplication } from '../src/http.js';
import { creerDepotNotifications } from '../src/notifications.js';
import { creerFluxNotifications } from '../src/sse.js';

test('les notifications MS3 conservent les détails de réservation, de paiement et de remboursement', async () => {
  const creees = [];
  const notifications = { async enregistrer(item) { creees.push(item); return item; } };
  const confirme = {
    source: 'MS3', eventType: 'RESERVATION_CONFIRMED', idReservation: 84, idClient: 7,
    nombrePlaces: 2, montantTotal: 780, dateConfirmation: '2026-12-25T10:30:00',
    statutPaiement: 'VALIDE', remboursementEffectue: false,
  };
  await traiterMessage(message(confirme), notifications);
  assert.equal(creees.length, 2);
  assert.match(creees[0].message, /réservation n°84/);
  assert.match(creees[0].message, /2 place\(s\)/);
  assert.match(creees[0].message, /780/);
  assert.match(creees[1].message, /paiement de 780/);
  assert.match(creees[1].message, /places sont bloquées/);

  creees.length = 0;
  await traiterMessage(message({ ...confirme, eventType: 'RESERVATION_CANCELLED', statutPaiement: 'REMBOURSE',
    remboursementEffectue: true, motifAnnulation: 'Changement de programme' }), notifications);
  assert.equal(creees.length, 2);
  assert.match(creees[0].message, /Changement de programme/);
  assert.match(creees[1].message, /remboursement simulé de 780/);
});

const evenement = {
  eventId: 'evt-72', eventType: 'INVITATION_SENT', schemaVersion: 1, source: 'MS4',
  invitationId: 72, missionId: 9, recipientId: 24, timestamp: '2026-12-09T10:00:00Z',
};
const message = (event = evenement) => Buffer.from(JSON.stringify(event));

test('valide le contrat, enregistre la notification et propage les échecs d’écriture', async () => {
  const appels = [];
  const depot = creerDepotNotifications({
    async query(sql, params) {
      appels.push(params);
      assert.match(sql, /ON CONFLICT \(event_id\) DO NOTHING/);
      return { rows: [] };
    },
  });
  await traiterMessage(message(), depot);
  await traiterMessage(message({ ...evenement, schemaVersion: 2 }), depot);
  assert.equal(appels.length, 1);
  assert.deepEqual(appels[0].slice(0, 5), ['evt-72', 72, 9, 24, evenement.timestamp]);
  await assert.rejects(traiterMessage(message(), {
    async enregistrer() { throw new Error('Base indisponible'); },
  }), /Base indisponible/);
});

test('diffuse après persistance aux seuls onglets du destinataire et conserve le statut', { timeout: 8000 }, async () => {
  const emetteur = await creerEmetteur();
  const stockage = new Map();
  const liste = (id) => [...stockage.values()].filter((n) => n.destinataire === id);
  const depot = {
    async enregistrer(n) {
      if (stockage.has(n.id)) return null;
      const notification = { ...n, lueLe: null };
      stockage.set(n.id, notification);
      return notification;
    },
    async lister(id) { return liste(id); },
    async nonLues(id) { return liste(id).filter((n) => !n.lueLe).length; },
    async marquerLue(id, utilisateur) {
      const n = stockage.get(id);
      if (!n || n.destinataire !== utilisateur) return false;
      n.lueLe ??= evenement.timestamp;
      return true;
    },
    async toutMarquerLu(utilisateur) {
      for (const n of liste(utilisateur)) n.lueLe ??= evenement.timestamp;
    },
  };
  const flux = creerFluxNotifications();
  const serveur = creerApplication(depot, emetteur.verificateur, flux).listen(0);
  await once(serveur, 'listening');
  const base = `http://127.0.0.1:${serveur.address().port}/api/notifications`;
  const jetons = {};
  for (const id of [24, 25, 72, 7, 8, 9]) jetons[id] = await emetteur.jeton({ id, role: 'TOURISTE' });
  const headers = (id) => ({ Authorization: `Bearer ${jetons[id] ?? 'jeton-inconnu'}` });
  const appeler = (path, id, method = 'GET') => fetch(base + path, { headers: headers(id), method });
  const compteur = async (id) => (await (await appeler('/unread-count', id)).json()).total;
  const ouvrir = async (id) => {
    const reponse = await fetch(base + '/stream', { headers: headers(id), signal: AbortSignal.timeout(5000) });
    assert.match(reponse.headers.get('content-type'), /text\/event-stream/);
    return reponse.body.pipeThrough(new TextDecoderStream()).getReader();
  };
  const lire = async (lecteur, valeur) => {
    let tampon = '';
    while (!tampon.includes(valeur)) {
      const { done, value } = await lecteur.read();
      assert.equal(done, false);
      tampon += value;
    }
    return tampon;
  };

  try {
    assert.equal((await fetch(base + '/stream')).status, 401);
    await traiterMessage(message(), depot, flux);
    assert.equal(await compteur(24), 1);
    assert.equal((await (await appeler('', 24)).json())[0].lueLe, null);

    const [onglet1, onglet2, autre] = await Promise.all([ouvrir(24), ouvrir(24), ouvrir(25)]);
    const suivant = { ...evenement, eventId: 'evt-73', invitationId: 73 };
    await traiterMessage(message(suivant), depot, flux);
    await traiterMessage(message(suivant), depot, flux);
    for (const onglet of [onglet1, onglet2]) {
      const texte = await lire(onglet, '"id":"evt-73"');
      assert.match(texte, /event: notification/);
    }
    await traiterMessage(message({ ...evenement, recipientId: 25, eventId: 'evt-75' }), depot, flux);
    const autreFlux = await lire(autre, '"id":"evt-75"');
    assert.doesNotMatch(autreFlux, /evt-73/);

    assert.equal(await compteur(24), 2);
    assert.equal((await appeler('/evt-73/read', 25, 'PATCH')).status, 404);
    assert.equal((await appeler('/evt-73/read', 24, 'PATCH')).status, 204);
    await lire(onglet1, 'event: lecture');
    assert.equal(await compteur(24), 1);
    await Promise.all([onglet1.cancel(), onglet2.cancel(), autre.cancel()]);

    await traiterMessage(message({ ...evenement, eventId: 'evt-74' }), depot, flux);
    const reprise = await ouvrir(24);
    assert.equal((await (await appeler('', 24)).json()).length, 3);
    assert.equal(await compteur(24), 2);
    assert.equal((await appeler('/read-all', 24, 'PATCH')).status, 204);
    await lire(reprise, 'event: lecture');
    assert.equal(await compteur(24), 0);
    assert.equal(await compteur(25), 1);
    await reprise.cancel();
  } finally {
    flux.fermer();
    await new Promise((resolve) => serveur.close(resolve));
  }
});

test('MS4 diffuse les décisions de négociation au destinataire', async () => {
  for (const eventType of ['PRICE_PROPOSED', 'PRICE_ACCEPTED', 'PRICE_REFUSED', 'CANDIDATURE_WITHDRAWN', 'INVITATION_EXPIRING_SOON', 'INVITATION_EXPIRED', 'PLANNING_CONFLICT', 'MISSION_CONFIRMED', 'MISSION_REMINDER', 'CANDIDATURE_SENT', 'CANDIDATURE_REFUSED', 'CANDIDATURE_EXPIRED', 'CANDIDATURE_EXPIRING_SOON']) {
    const recus = [];
    await traiterMessage(message({ ...evenement, eventType, proposedPrice: 170 }),
      { enregistrer: async n => n }, { publier: (id, type, n) => recus.push([id, type, n]) });
    assert.equal(recus.length, 1);
    assert.equal(recus[0][0], 24);
    assert.equal(recus[0][2].type, eventType);
    if (eventType === 'PRICE_PROPOSED') assert.match(recus[0][2].message, /170 DT/);
  }
});
