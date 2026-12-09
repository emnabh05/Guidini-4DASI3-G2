import assert from 'node:assert/strict';
import { test } from 'node:test';
import { creerAnnuaireAdministrateurs, idsAdministrateursConfigures } from '../src/administrateurs.js';
import { traiterMessage } from '../src/consumer.js';
import { creerDepotNotifications } from '../src/notifications.js';

const base = {
  eventId: '550e8400-e29b-41d4-a716-446655440000', eventType: 'PRODUCT_SUBMITTED', schemaVersion: 1, source: 'MS2',
  resourceType: 'PRODUCT', resourceId: 12, resourceTitle: 'Découverte de Sidi Bou Saïd', category: 'ACTIVITE',
  senderId: 5, recipientId: null, recipientRole: 'ADMIN', status: 'EN_ATTENTE', refusalReason: null,
  timestamp: '2026-12-09T14:30:00Z',
};
const message = (e) => Buffer.from(JSON.stringify({ ...base, ...e }));

function simulation(admins = [2, 9]) {
  const enregistrees = [];
  const diffusees = [];
  const ids = new Set();
  return {
    enregistrees, diffusees,
    depot: { async enregistrer(n) { if (ids.has(n.id)) return null; ids.add(n.id); enregistrees.push(n); return { ...n, lueLe: null }; } },
    flux: { publier: (destinataire, type, data) => diffusees.push({ destinataire, type, data }) },
    annuaire: creerAnnuaireAdministrateurs(admins),
  };
}

test('soumission : une notification par administrateur configuré, avec identifiant distinct', async () => {
  const s = simulation([2, 9]);
  await traiterMessage(message({}), s.depot, s.flux, s.annuaire);
  assert.deepEqual(s.enregistrees.map((n) => n.destinataire), [2, 9]);
  assert.deepEqual(s.enregistrees.map((n) => n.id), [`${base.eventId}:2`, `${base.eventId}:9`]);
  assert.equal(s.enregistrees[0].titre, 'Nouvelle demande de validation');
  assert.equal(s.enregistrees[0].message, 'Le prestataire a soumis le produit touristique « Découverte de Sidi Bou Saïd » pour validation.');
  assert.equal(s.enregistrees[0].resourceType, 'PRODUCT');
  assert.equal(s.enregistrees[0].resourceId, 12);
  assert.equal(s.enregistrees[0].missionId, null);
  assert.deepEqual(s.diffusees.map((d) => [d.destinataire, d.type]), [[2, 'notification'], [9, 'notification']]);
});

test('les six événements de MS2 produisent le bon titre et le bon message', async () => {
  const cas = [
    ['PRODUCT_SUBMITTED', 'PRODUCT', { recipientId: null, recipientRole: 'ADMIN' }, 'Nouvelle demande de validation', 'Le prestataire a soumis le produit touristique « T » pour validation.'],
    ['PRODUCT_PUBLISHED', 'PRODUCT', { recipientId: 5, recipientRole: 'PRESTATAIRE' }, 'Produit publié avec succès', 'Votre produit touristique « T » a été validé et publié.'],
    ['PRODUCT_REFUSED', 'PRODUCT', { recipientId: 5, recipientRole: 'PRESTATAIRE' }, 'Produit refusé', 'Votre produit touristique « T » a été refusé par l’administrateur.'],
    ['OFFER_SUBMITTED', 'OFFER', { recipientId: null, recipientRole: 'ADMIN' }, 'Nouvelle offre en attente de validation', 'Le prestataire a soumis l’offre touristique « T » pour validation.'],
    ['OFFER_PUBLISHED', 'OFFER', { recipientId: 5, recipientRole: 'PRESTATAIRE' }, 'Offre publiée avec succès', 'Votre offre touristique « T » a été validée et publiée.'],
    ['OFFER_REFUSED', 'OFFER', { recipientId: 5, recipientRole: 'PRESTATAIRE' }, 'Offre touristique refusée', 'Votre offre touristique « T » a été refusée par l’administrateur.'],
  ];
  for (const [eventType, resourceType, dest, titre, texte] of cas) {
    const s = simulation([2]);
    await traiterMessage(message({ eventType, resourceType, resourceTitle: 'T', ...dest }), s.depot, s.flux, s.annuaire);
    assert.equal(s.enregistrees.length, 1, eventType);
    assert.equal(s.enregistrees[0].titre, titre, eventType);
    assert.equal(s.enregistrees[0].message, texte, eventType);
    assert.equal(s.enregistrees[0].destinataire, dest.recipientId ?? 2, eventType);
  }
});

test('publication et refus : notification pour le seul prestataire, avec le motif et l’eventId', async () => {
  const s = simulation([2, 9]);
  await traiterMessage(message({ eventType: 'PRODUCT_REFUSED', recipientId: 5, recipientRole: 'PRESTATAIRE',
    status: 'REFUSEE', refusalReason: 'Photos manquantes', senderId: 2 }), s.depot, s.flux, s.annuaire);
  assert.equal(s.enregistrees.length, 1);
  assert.equal(s.enregistrees[0].id, base.eventId);
  assert.equal(s.enregistrees[0].destinataire, 5);
  assert.match(s.enregistrees[0].message, /refusé par l’administrateur\. Motif : Photos manquantes$/);
  assert.deepEqual(s.diffusees.map((d) => d.destinataire), [5]);
});

test('une relivraison Kafka (même eventId) ne recrée ni ne rediffuse la notification', async () => {
  const s = simulation([2]);
  await traiterMessage(message({}), s.depot, s.flux, s.annuaire);
  await traiterMessage(message({}), s.depot, s.flux, s.annuaire);
  assert.equal(s.enregistrees.length, 1);
  assert.equal(s.diffusees.length, 1);
});

test('événements de MS2 invalides ignorés sans notification', async () => {
  const invalides = [
    { schemaVersion: 2 }, { eventType: 'PRODUCT_DELETED' }, { resourceType: 'OFFER' }, { resourceId: 0 },
    { eventId: 'avec espace' }, { timestamp: 'hier' },
    { eventType: 'PRODUCT_PUBLISHED', recipientId: null, recipientRole: 'PRESTATAIRE' },
    { recipientId: null, recipientRole: 'TOURISTE' },
  ];
  for (const e of invalides) {
    const s = simulation([2]);
    await traiterMessage(message(e), s.depot, s.flux, s.annuaire);
    assert.equal(s.enregistrees.length, 0, JSON.stringify(e));
  }
});

test('sans administrateur configuré, rien n’est distribué et rien ne plante', async () => {
  const s = simulation([]);
  await assert.doesNotReject(traiterMessage(message({}), s.depot, s.flux, s.annuaire));
  assert.equal(s.enregistrees.length, 0);
});

test('une panne d’écriture est propagée pour que Kafka relivre le message', async () => {
  const s = simulation([2]);
  await assert.rejects(traiterMessage(message({}), { async enregistrer() { throw new Error('Base indisponible'); } }, s.flux, s.annuaire),
    /Base indisponible/);
});

test('les messages de MS4 ne sont pas affectés', async () => {
  const s = simulation([2]);
  await traiterMessage(Buffer.from(JSON.stringify({ eventId: 'evt-72', eventType: 'INVITATION_SENT', schemaVersion: 1,
    source: 'MS4', invitationId: 72, missionId: 9, recipientId: 24, timestamp: '2026-12-09T10:00:00Z' })), s.depot, s.flux, s.annuaire);
  assert.equal(s.enregistrees.length, 1);
  assert.equal(s.enregistrees[0].titre, 'Nouvelle invitation');
  assert.equal(s.enregistrees[0].destinataire, 24);
});

test('le dépôt écrit la ressource de MS2 sans mission et lit missionId null', async () => {
  let params;
  const depot = creerDepotNotifications({
    async query(sql, p) {
      params = p;
      assert.match(sql, /resource_type, resource_id/);
      return { rows: [{ id: p[0], invitationId: null, missionId: null, type: p[5], titre: p[6], message: p[7],
        creeLe: p[4], lueLe: null, resourceType: p[8], resourceId: '12' }] };
    },
  });
  const creee = await depot.enregistrer({ id: 'e1', invitationId: null, missionId: null, destinataire: 2,
    creeLe: base.timestamp, type: 'PRODUCT_SUBMITTED', titre: 't', message: 'm', resourceType: 'PRODUCT', resourceId: 12 });
  assert.deepEqual(params.slice(0, 5), ['e1', null, null, 2, base.timestamp]);
  assert.deepEqual(params.slice(8), ['PRODUCT', 12]);
  assert.equal(creee.missionId, null);
  assert.equal(creee.resourceId, 12);
});

test('MS7_ADMIN_IDS : liste nettoyée, valeurs invalides et doublons écartés', () => {
  assert.deepEqual(idsAdministrateursConfigures('2, 9,2,abc,-1,0,'), [2, 9]);
  assert.deepEqual(idsAdministrateursConfigures(undefined), []);
  assert.deepEqual(idsAdministrateursConfigures(''), []);
});
