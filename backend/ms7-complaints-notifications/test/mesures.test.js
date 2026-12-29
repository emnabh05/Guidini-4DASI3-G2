import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { creerApplication } from '../src/http.js';

test('les mesures Prometheus comptent les requêtes par modèle de route', async (t) => {
  const serveur = creerApplication({ marquerLue: async () => true }, async () => ({ utilisateurId: 7, role: 'TOURISTE' })).listen(0);
  t.after(() => serveur.close());
  await once(serveur, 'listening');
  const base = `http://localhost:${serveur.address().port}`;

  const reponse = await fetch(`${base}/api/notifications/42/lecture`, { method: 'PATCH', headers: { Authorization: 'Bearer jeton' } });
  assert.equal(reponse.status, 204);
  const mesures = await (await fetch(`${base}/metrics`)).text();

  assert.match(mesures, /http_server_requests_seconds_count\{method="PATCH",uri="\/api\/notifications\/:invitationId\/lecture",status="204"\} 1/);
  assert.doesNotMatch(mesures, /notifications\/42/);
});
