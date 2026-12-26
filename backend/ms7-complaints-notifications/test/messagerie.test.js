import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { decodeJwt, jwtVerify } from 'jose';
import { creerEmetteur } from './emetteur.js';
import { creerApplication } from '../src/http.js';
import { creerAnnuaireMessagerie, creerClientStream, idConversation, participants } from '../src/messagerie.js';

const COMPTES = {
  1: { prenom: 'Ad', nom: 'Min', role: 'ADMIN', statut: 'ACTIF' },
  2: { prenom: 'A', nom: 'Gence', role: 'PRESTATAIRE', statut: 'ACTIF' },
  5: { prenom: 'Tou', nom: 'Riste', role: 'TOURISTE', statut: 'ACTIF', email: 'prive@example.com' },
  6: { prenom: 'Autre', nom: 'Touriste', role: 'TOURISTE', statut: 'ACTIF' },
  8: { prenom: 'Gu', nom: 'Ide', role: 'GUIDE', statut: 'ACTIF' },
  7: { prenom: 'Sus', nom: 'Pendu', role: 'PRESTATAIRE', statut: 'SUSPENDU' },
};
const json = (corps, status = 200) => new Response(JSON.stringify(corps), { status });

/** Faux MS1, MS2 et Stream : aucun appel réseau dans les tests. */
function fauxServices() {
  const appels = [];
  const conversations = new Set();
  const fetchImpl = async (url, { method = 'GET', body, headers } = {}) => {
    const { host, pathname } = new URL(url);
    const corps = body && JSON.parse(body);
    if (host === 'ms2') return json([{ proprietaireId: 2 }, { proprietaireId: 7 }, { proprietaireId: 2 }]);
    if (host === 'ms1') {
      if (pathname === '/api/professionnels') return json([{ idUtilisateur: 8 }]);
      if (pathname === '/api/utilisateurs') return json(Object.entries(COMPTES).map(([id, c]) => ({ idUtilisateur: Number(id), ...c })));
      const [, id, prestataire] = /utilisateurs\/(\d+)(\/prestataire)?$/.exec(pathname);
      if (!COMPTES[id]) return json({}, 404);
      return json(prestataire ? { raisonSociale: `Agence ${id}` } : { idUtilisateur: Number(id), ...COMPTES[id] });
    }
    appels.push({ method, chemin: pathname.replace('/api/v2', ''), corps, headers });
    if (pathname.endsWith('/app')) return json({ app: { channel_configs: { messaging: {}, team: {} } } });
    if (pathname.endsWith('/calltypes')) return json({ call_types: { default: {}, audio_call: {} } });
    if (pathname.endsWith('/chat/channels')) {
      return json({ channels: conversations.has(corps.filter_conditions.cid) ? [{}] : [] });
    }
    const ouverte = /messaging\/([^/]+)\/query$/.exec(pathname);
    if (ouverte) conversations.add(`messaging:${ouverte[1]}`);
    return json({});
  };
  return { appels, fetchImpl };
}

async function demarrer(stream, annuaire) {
  const emetteur = await creerEmetteur();
  const serveur = creerApplication({}, emetteur.verificateur, undefined, { messagerie: { stream, annuaire } }).listen(0);
  await once(serveur, 'listening');
  const appeler = async (id, role, method, chemin, body) => {
    const reponse = await fetch(`http://127.0.0.1:${serveur.address().port}/api/messagerie${chemin}`, {
      method, body: body && JSON.stringify(body),
      headers: { ...(id ? { Authorization: `Bearer ${await emetteur.jeton({ id, role })}` } : {}), 'Content-Type': 'application/json' },
    });
    return { status: reponse.status, corps: await reponse.json().catch(() => null) };
  };
  return { appeler, fermer: () => serveur.close() };
}

test('la messagerie contrôle qui écrit à qui et ne donne jamais le secret', async () => {
  const { appels, fetchImpl } = fauxServices();
  const stream = creerClientStream({ cle: 'cle-publique', secret: 'secret-prive', fetchImpl });
  const annuaire = creerAnnuaireMessagerie({ ms1Url: 'http://ms1', ms2Url: 'http://ms2', fetchImpl,
    administrateurs: { async lister() { return [1]; } } });
  const { appeler, fermer } = await demarrer(stream, annuaire);
  const noms = (r) => r.corps.map((c) => c.nom);
  try {
    assert.equal((await appeler(null, null, 'POST', '/session')).status, 401);
    assert.equal((await appeler(8, null, 'POST', '/session')).status, 403);

    const session = await appeler(5, 'TOURISTE', 'POST', '/session');
    assert.equal(session.status, 200);
    assert.ok(!JSON.stringify(session.corps).includes('secret-prive'));
    const { payload } = await jwtVerify(session.corps.jeton, new TextEncoder().encode('secret-prive'));
    assert.equal(payload.user_id, 'u5');
    assert.equal(payload.server, undefined);
    assert.ok(payload.exp - payload.iat < 3700);
    assert.ok(!JSON.stringify(appels).includes('prive@example.com'));

    // Les droits par défaut de Stream sont retirés avant la première conversation, une seule fois.
    const droits = () => appels.filter((a) => a.corps?.grants);
    assert.equal(droits().length, 5);
    assert.ok(droits().every((a) => !JSON.stringify(a.corps.grants).includes('create-c')));
    assert.equal(decodeJwt(appels[0].headers.Authorization).server, true);

    assert.deepEqual(noms(await appeler(5, 'TOURISTE', 'GET', '/contacts')), ['Ad Min', 'Agence 2', 'Gu Ide']);
    assert.deepEqual(noms(await appeler(2, 'PRESTATAIRE', 'GET', '/contacts')), ['Ad Min', 'Gu Ide']);
    assert.deepEqual(noms(await appeler(8, 'GUIDE', 'GET', '/contacts')), ['Ad Min']);
    assert.equal((await appeler(1, 'ADMIN', 'GET', '/contacts')).corps.length, 4);

    const ecrire = (id, role, destinataireId) => appeler(id, role, 'POST', '/conversations', { destinataireId });
    assert.equal((await ecrire(5, 'TOURISTE', 5)).status, 400);
    assert.equal((await ecrire(5, 'TOURISTE', '2')).status, 400);
    assert.equal((await ecrire(5, 'TOURISTE', 99)).status, 404);
    assert.equal((await ecrire(5, 'TOURISTE', 7)).status, 404);
    assert.equal((await ecrire(5, 'TOURISTE', 6)).status, 403);
    assert.equal((await ecrire(2, 'PRESTATAIRE', 5)).status, 403);
    assert.deepEqual((await ecrire(5, 'TOURISTE', 2)).corps, { id: 'direct-2-5' });
    assert.equal((await ecrire(2, 'PRESTATAIRE', 5)).status, 201);
    assert.equal((await ecrire(8, 'GUIDE', 5)).status, 403);
    assert.equal((await ecrire(5, 'TOURISTE', 8)).status, 201);
    assert.equal((await ecrire(8, 'GUIDE', 5)).status, 201);
    assert.equal(droits().length, 5);

    const telephoner = (id, role, conversation) => appeler(id, role, 'POST', `/conversations/${conversation}/appels`);
    assert.equal((await telephoner(2, 'PRESTATAIRE', 'direct-2-5')).status, 201);
    assert.deepEqual(appels.at(-1).corps.data, { created_by_id: 'u2', members: [{ user_id: 'u2' }, { user_id: 'u5' }] });
    const visio = await appeler(5, 'TOURISTE', 'POST', '/conversations/direct-2-5/appels', { video: true });
    assert.equal(visio.corps.type, 'default');
    assert.ok(appels.at(-1).chemin.includes('/call/default/'));
    assert.equal((await telephoner(6, 'TOURISTE', 'direct-2-5')).status, 404);
    assert.equal((await telephoner(5, 'TOURISTE', 'direct-5-6')).status, 404);
  } finally {
    fermer();
  }
});

test('la messagerie répond 503 sans clés et 502 si Stream est en panne', async () => {
  const { fetchImpl } = fauxServices();
  assert.equal(creerClientStream({ cle: '', secret: '' }), null);
  const annuaire = creerAnnuaireMessagerie({ ms1Url: 'http://ms1', ms2Url: 'http://ms2', fetchImpl,
    administrateurs: { async lister() { return [1]; } } });
  const sansCle = await demarrer(null, annuaire);
  const enPanne = await demarrer(creerClientStream({ cle: 'c', secret: 's', fetchImpl: async () => json({ code: 9 }, 500) }), annuaire);
  try {
    assert.equal((await sansCle.appeler(5, 'TOURISTE', 'POST', '/session')).status, 503);
    assert.equal((await enPanne.appeler(5, 'TOURISTE', 'POST', '/session')).status, 502);
  } finally {
    sansCle.fermer();
    enPanne.fermer();
  }
});

test('une paire de comptes n’a qu’une conversation', () => {
  assert.equal(idConversation(9, 2), idConversation(2, 9));
  assert.deepEqual(participants('direct-2-9'), [2, 9]);
  for (const id of ['direct-9-2', 'direct-2-2', 'direct-2', 'x', 'direct-2-9-1']) assert.equal(participants(id), null);
});
