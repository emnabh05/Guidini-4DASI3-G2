import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { creerApplication } from '../src/http.js';
import { documentation } from '../src/openapi.js';
import { creerRoutesConflits } from '../src/routes-conflits.js';
import { creerRoutesMessagerie } from '../src/routes-messagerie.js';
import { creerRoutesReclamations } from '../src/routes-reclamations.js';

/** Routes réellement déclarées dans un routeur Express, au format « PATCH /api/conflits/{id} ». */
function routes(routeur, prefixe = '') {
  return routeur.stack.filter((couche) => couche.route).flatMap(({ route }) =>
    Object.keys(route.methods).map((methode) =>
      `${methode.toUpperCase()} ${(prefixe + route.path).replace(/\/$/, '').replace(/:(\w+)/g, '{$1}')}`));
}
const operations = Object.entries(documentation.paths).flatMap(([chemin, methodes]) =>
  Object.entries(methodes).map(([methode, operation]) => ({ nom: `${methode.toUpperCase()} ${chemin}`, chemin, operation })));

test('la documentation est publique et décrit exactement les routes de MS7', async (t) => {
  const app = creerApplication({}, async () => { throw new Error('jeton refusé'); });
  const serveur = app.listen(0, '127.0.0.1');
  t.after(() => serveur.close());
  await once(serveur, 'listening');
  const reponse = await fetch(`http://127.0.0.1:${serveur.address().port}/v3/api-docs`);
  assert.equal(reponse.status, 200);
  assert.deepEqual(await reponse.json(), documentation);

  const reelles = [
    ...routes(app.router).filter((route) => route.includes(' /api/')),
    ...routes(creerRoutesReclamations({}, {}), '/api/reclamations'),
    ...routes(creerRoutesConflits({}, {}), '/api/conflits'),
    ...routes(creerRoutesMessagerie(null, {}), '/api/messagerie'),
  ];
  assert.deepEqual(operations.map(({ nom }) => nom).sort(), reelles.sort());
});

test('chaque opération décrit sa réussite, le 401 et ses paramètres ; chaque schéma cité existe', () => {
  for (const { nom, chemin, operation } of operations) {
    const codes = Object.keys(operation.responses);
    assert.ok(codes.some((code) => code.startsWith('2')), `${nom} : réussite absente`);
    assert.ok(codes.includes('401'), `${nom} : 401 absent`);
    if (!nom.startsWith('GET')) assert.ok(codes.includes('403') && codes.includes('503'), `${nom} : 403 ou 503 absent`);
    const decrits = (operation.parameters ?? []).filter((p) => p.in === 'path').map((p) => p.name);
    assert.deepEqual(decrits, [...chemin.matchAll(/\{(\w+)\}/g)].map((m) => m[1]), nom);
  }
  for (const [, schema] of JSON.stringify(documentation).matchAll(/#\/components\/schemas\/(\w+)/g)) {
    assert.ok(documentation.components.schemas[schema], `schéma ${schema} absent`);
  }
});
