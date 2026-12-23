import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { SignJWT, generateKeyPair } from 'jose';
import { creerApplication } from '../src/http.js';
import { creerControleStatut } from '../src/jetons.js';
import { AUDIENCE, ISSUER, creerEmetteur } from './emetteur.js';

async function demarrer(t, options = {}) {
  const emetteur = await creerEmetteur();
  const notifications = { async lister() { return []; } };
  const serveur = creerApplication(notifications, emetteur.verificateur, undefined, options).listen(0, '127.0.0.1');
  await once(serveur, 'listening');
  t.after(() => serveur.close());
  const base = `http://127.0.0.1:${serveur.address().port}`;
  const appeler = (jeton, chemin = '/api/notifications', method = 'GET', entetes = {}) =>
    fetch(base + chemin, { method, headers: { ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}), ...entetes } });
  return { emetteur, appeler };
}

test('jeton Keycloak valide accepté ; absent, falsifié, expiré, mauvais issuer/audience/clé refusés', async (t) => {
  const { emetteur, appeler } = await demarrer(t);
  const valide = await emetteur.jeton({ id: 5, role: 'TOURISTE' });
  assert.equal((await appeler(valide)).status, 200);
  assert.equal((await appeler(null)).status, 401);
  assert.equal((await appeler(valide.slice(0, -3) + 'abc')).status, 401);
  assert.equal((await appeler(await emetteur.jeton({ id: 5, role: 'TOURISTE' }, { expiration: Math.floor(Date.now() / 1000) - 60 }))).status, 401);
  assert.equal((await appeler(await emetteur.jeton({ id: 5, role: 'TOURISTE' }, { issuer: 'http://pirate/realms/x' }))).status, 401);
  assert.equal((await appeler(await emetteur.jeton({ id: 5, role: 'TOURISTE' }, { audience: 'autre-api' }))).status, 401);
  const { privateKey: autreCle } = await generateKeyPair('RS256');
  assert.equal((await appeler(await emetteur.jeton({ id: 5, role: 'TOURISTE' }, { cle: autreCle }))).status, 401);
  // sans claim guidini_id : pas d'identité métier
  assert.equal((await appeler(await emetteur.jeton({ role: 'TOURISTE' }))).status, 401);
});

test('un jeton HS256 (ancien système) est refusé', async (t) => {
  const { appeler } = await demarrer(t);
  const ancien = await new SignJWT({ guidini_id: 5, realm_access: { roles: ['ADMIN'] } })
    .setProtectedHeader({ alg: 'HS256' }).setIssuer(ISSUER).setAudience(AUDIENCE)
    .setExpirationTime('2m').sign(new TextEncoder().encode('un-secret-hmac-de-32-octets-minimum!!'));
  assert.equal((await appeler(ancien)).status, 401);
});

test('les en-têtes d’identité forgés par le client sont ignorés', async (t) => {
  const { appeler } = await demarrer(t);
  assert.equal((await appeler(null, '/api/notifications', 'GET', { 'X-User-Id': '1', 'X-User-Role': 'ADMIN' })).status, 401);
});

test('écriture refusée si MS1 indique un compte suspendu ou ne répond pas ; lecture non concernée', async (t) => {
  let statut = 'ACTIF';
  const ms1 = (_url, _options) => statut === 'PANNE'
    ? Promise.resolve({ ok: false, status: 500 })
    : Promise.resolve({ ok: true, status: 200, json: async () => ({ idUtilisateur: 5, statut }) });
  const controle = creerControleStatut('http://ms1', { ttlMs: 0, fetchImpl: ms1 });
  const { emetteur, appeler } = await demarrer(t, { statutCompte: controle });
  const jeton = await emetteur.jeton({ id: 5, role: 'TOURISTE' });
  assert.equal((await appeler(jeton, '/api/notifications/read-all', 'PATCH')).status === 403, false);
  statut = 'SUSPENDU';
  assert.equal((await appeler(jeton, '/api/notifications/read-all', 'PATCH')).status, 403);
  assert.equal((await appeler(jeton, '/api/notifications')).status, 200);
  statut = 'PANNE';
  assert.equal((await appeler(jeton, '/api/notifications/read-all', 'PATCH')).status, 503);
});
