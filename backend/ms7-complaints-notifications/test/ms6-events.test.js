import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creerAnnuaireAdministrateurs } from '../src/administrateurs.js';
import { traiterMessage } from '../src/consumer.js';

const base = {
  schemaVersion: 1,
  source: 'MS6',
  eventId: 'ms6:commentaire:42',
  eventType: 'COMMENT_ADDED',
  postId: 12,
  postTitle: 'Découverte de Sidi Bou Saïd',
  commentaireId: 42,
  auteurCommentaireId: 5,
  auteurCommentaireNom: 'Sarra Trabelsi',
  recipientId: 1,
  timestamp: '2026-12-10T17:15:00Z',
};

const message = (e) => Buffer.from(JSON.stringify({ ...base, ...e }));

function simulation() {
  const enregistrees = [];
  const diffusees = [];
  const ids = new Set();
  return {
    enregistrees,
    diffusees,
    depot: {
      async enregistrer(n) {
        if (ids.has(n.id)) return null;
        ids.add(n.id);
        enregistrees.push(n);
        return { ...n, lueLe: null };
      },
    },
    flux: { publier: (destinataire, type, data) => diffusees.push({ destinataire, type, data }) },
    annuaire: creerAnnuaireAdministrateurs([2]),
  };
}

test('MS6 : événement valide crée une notification pour recipientId et la diffuse en SSE', async () => {
  const s = simulation();
  await traiterMessage(message({}), s.depot, s.flux, s.annuaire);

  assert.equal(s.enregistrees.length, 1);
  assert.deepEqual(s.enregistrees[0], {
    id: 'ms6:commentaire:42',
    type: 'COMMENT_ADDED',
    titre: 'Nouveau commentaire',
    message: 'Sarra Trabelsi a commenté votre publication « Découverte de Sidi Bou Saïd ».',
    missionId: null,
    invitationId: null,
    destinataire: 1,
    creeLe: '2026-12-10T17:15:00Z',
    resourceType: 'POST',
    resourceId: 12,
  });
  assert.deepEqual(s.diffusees.map((d) => [d.destinataire, d.type]), [[1, 'notification']]);
});

test('MS6 : une relivraison Kafka (même eventId) ne recrée ni ne rediffuse la notification', async () => {
  const s = simulation();
  await traiterMessage(message({}), s.depot, s.flux, s.annuaire);
  await traiterMessage(message({}), s.depot, s.flux, s.annuaire);

  assert.equal(s.enregistrees.length, 1);
  assert.equal(s.diffusees.length, 1);
});

test('MS6 : événements invalides ignorés sans notification ni plantage', async () => {
  const invalides = [
    { schemaVersion: 2 },
    { eventType: 'POST_DELETED' },
    { eventId: 'avec espace' },
    { eventId: '' },
    { postId: 0 },
    { postId: -3 },
    { recipientId: 0 },
    { recipientId: null },
    { timestamp: 'hier' },
    { timestamp: 1733850000000 },
  ];
  for (const e of invalides) {
    const s = simulation();
    await assert.doesNotReject(traiterMessage(message(e), s.depot, s.flux, s.annuaire));
    assert.equal(s.enregistrees.length, 0, JSON.stringify(e));
  }
});

test('MS6 : une erreur d’écriture en base est propagée pour relivraison Kafka', async () => {
  const s = simulation();
  await assert.rejects(
    traiterMessage(message({}), { async enregistrer() { throw new Error('Base indisponible'); } }, s.flux, s.annuaire),
    /Base indisponible/,
  );
});

test('MS6 : les messages de MS2 et MS4 ne sont pas affectés', async () => {
  const s = simulation();
  await traiterMessage(Buffer.from(JSON.stringify({
    eventId: '550e8400-e29b-41d4-a716-446655440000',
    eventType: 'PRODUCT_PUBLISHED',
    schemaVersion: 1,
    source: 'MS2',
    resourceType: 'PRODUCT',
    resourceId: 12,
    resourceTitle: 'Carthage',
    recipientId: 5,
    recipientRole: 'PRESTATAIRE',
    timestamp: '2026-12-09T14:30:00Z',
  })), s.depot, s.flux, s.annuaire);

  await traiterMessage(Buffer.from(JSON.stringify({
    eventId: 'evt-72',
    eventType: 'INVITATION_SENT',
    schemaVersion: 1,
    source: 'MS4',
    invitationId: 72,
    missionId: 9,
    recipientId: 24,
    timestamp: '2026-12-09T10:00:00Z',
  })), s.depot, s.flux, s.annuaire);

  assert.equal(s.enregistrees.length, 2);
  assert.equal(s.enregistrees[0].titre, 'Produit publié avec succès');
  assert.equal(s.enregistrees[1].titre, 'Nouvelle invitation');
});
