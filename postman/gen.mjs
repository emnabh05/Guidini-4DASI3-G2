// Genere postman/Guidini-Keycloak.postman_collection.json (node postman/gen.mjs)
import { writeFileSync } from 'node:fs';
const tests = (code, ...attendus) => [{ listen: 'test', script: { type: 'text/javascript', exec: [
  `pm.test('statut attendu ${attendus.join(' ou ')}', () => pm.expect([${attendus}]).to.include(pm.response.code));`, ...(code ? [code] : []) ] } }];
const req = (name, method, path, { jeton, body, attendu = [200], code, headers = [] } = {}) => ({
  name, event: tests(code, ...attendu),
  request: { method, header: [...(body ? [{ key: 'Content-Type', value: 'application/json' }] : []), ...headers],
    ...(jeton ? { auth: { type: 'bearer', bearer: [{ key: 'token', value: `{{${jeton}}}`, type: 'string' }] } } : { auth: { type: 'noauth' } }),
    url: `{{gateway}}${path}`, ...(body ? { body: { mode: 'raw', raw: JSON.stringify(body, null, 2) } } : {}) } });
const dossier = (name, item) => ({ name, item });
const collection = {
  info: { name: 'Guidini - Keycloak (Sprint 8)', schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json',
    description: 'Prerequis : Keycloak (8180), Eureka, MS1..MS7, Gateway (8080). Les jetons s\'obtiennent avec "Authorization > OAuth 2.0 > Get New Access Token" : Grant type Authorization Code (With PKCE), Code challenge S256, Auth URL {{kc}}/realms/Guidini/protocol/openid-connect/auth, Access Token URL .../token, Client ID guidini-postman-dev (public, pas de secret), Callback https://oauth.pstmn.io/v1/callback. Copier le token dans la variable d\'environnement correspondante (token_touriste, token_prestataire, token_admin, token_suspendu...). Les comptes se creent par POST /api/utilisateurs (MS1 cree aussi le compte Keycloak).' },
  variable: [{ key: 'gateway', value: 'http://localhost:8080' }, { key: 'kc', value: 'http://localhost:8180' },
    { key: 'id_touriste', value: '0' }, { key: 'id_autre', value: '0' }],
  item: [
    dossier('1. Inscription', [
      req('Inscription touriste (publique)', 'POST', '/api/utilisateurs', { attendu: [201, 409],
        body: { nom: 'Test', prenom: 'Touriste', email: 'touriste.postman@guidini.tn', motDePasse: 'MotDePasse-Test-1', role: 'TOURISTE' } }),
      req('Inscription ADMIN anonyme interdite', 'POST', '/api/utilisateurs', { attendu: [403],
        body: { nom: 'Pirate', prenom: 'X', email: 'pirate@guidini.tn', motDePasse: 'MotDePasse-Test-1', role: 'ADMIN' } }),
      req('Mot de passe trop court refuse', 'POST', '/api/utilisateurs', { attendu: [400],
        body: { nom: 'Court', prenom: 'X', email: 'court@guidini.tn', motDePasse: '123', role: 'TOURISTE' } }),
    ]),
    dossier('2. Sans jeton / jeton invalide', [
      req('GET /api/utilisateurs/me sans jeton', 'GET', '/api/utilisateurs/me', { attendu: [401] }),
      req('Jeton falsifie', 'GET', '/api/utilisateurs/me', { attendu: [401], headers: [{ key: 'Authorization', value: 'Bearer eyJhbGciOiJSUzI1NiJ9.e30.signature-invalide' }] }),
      req('Catalogue public sans jeton', 'GET', '/api/produits', { attendu: [200] }),
      req('Reservations sans jeton', 'GET', '/api/reservations/client/1', { attendu: [401] }),
    ]),
    dossier('3. Identite et en-tetes forges', [
      req('Mon profil (touriste)', 'GET', '/api/utilisateurs/me', { jeton: 'token_touriste', code: "pm.environment.set('id_touriste', pm.response.json().idUtilisateur);" }),
      req('En-tetes X-User-* forges ignores', 'GET', '/api/reservations/client/{{id_autre}}', { jeton: 'token_touriste', attendu: [403],
        headers: [{ key: 'X-User-Id', value: '{{id_autre}}' }, { key: 'X-User-Role', value: 'ADMIN' }] }),
      req('En-tetes forges sans jeton', 'GET', '/api/reservations/client/1', { attendu: [401], headers: [{ key: 'X-User-Id', value: '1' }, { key: 'X-User-Role', value: 'ADMIN' }] }),
    ]),
    dossier('4. Roles', [
      req('Touriste : liste de tous les utilisateurs interdite', 'GET', '/api/utilisateurs', { jeton: 'token_touriste', attendu: [403] }),
      req('Admin : liste des utilisateurs', 'GET', '/api/utilisateurs', { jeton: 'token_admin' }),
      req('Touriste : gestion catalogue interdite', 'GET', '/api/produits/gestion', { jeton: 'token_touriste', attendu: [403] }),
      req('Touriste : creation de produit interdite', 'POST', '/api/produits', { jeton: 'token_touriste', attendu: [403], body: { categorie: 'ACTIVITE', titre: 'X' } }),
      req('Touriste : toutes les reservations interdit', 'GET', '/api/reservations', { jeton: 'token_touriste', attendu: [403] }),
      req('Admin : toutes les reservations', 'GET', '/api/reservations', { jeton: 'token_admin' }),
    ]),
    dossier('5. Propriete (acces direct aux ressources d\'autrui)', [
      req('Touriste lit les reservations d\'un autre', 'GET', '/api/reservations/client/{{id_autre}}', { jeton: 'token_touriste', attendu: [403] }),
      req('Touriste lit le profil touriste d\'un autre', 'GET', '/api/utilisateurs/{{id_autre}}/profil-touriste', { jeton: 'token_touriste', attendu: [403] }),
      req('Touriste lit le fil d\'un autre (MS5)', 'GET', '/api/touristes/{{id_autre}}/interets', { jeton: 'token_touriste', attendu: [403] }),
      req('Touriste modifie un autre utilisateur', 'PUT', '/api/utilisateurs/{{id_autre}}', { jeton: 'token_touriste', attendu: [403], body: { nom: 'X', prenom: 'Y', email: 'x@y.tn', role: 'ADMIN' } }),
      req('Touriste reserve pour un autre client', 'POST', '/api/reservations', { jeton: 'token_touriste', attendu: [403],
        body: { idClient: '{{id_autre}}', typeReservation: 'ACTIVITE', idActivite: 1, nombrePlaces: 1, participants: ['A'], dateExperience: '2030-01-01T10:00:00' } }),
    ]),
    dossier('6. Compte suspendu avec ancien jeton encore valide', [
      req('Admin suspend le compte (id_suspendu)', 'PATCH', '/api/admin/utilisateurs/{{id_suspendu}}/statut', { jeton: 'token_admin', attendu: [200], body: { statut: 'SUSPENDU' } }),
      req('Ancien jeton : MS1 refuse', 'GET', '/api/utilisateurs/me', { jeton: 'token_suspendu', attendu: [403] }),
      req('Ancien jeton : ecriture MS3 refusee', 'POST', '/api/reservations', { jeton: 'token_suspendu', attendu: [403],
        body: { idClient: '{{id_suspendu}}', typeReservation: 'ACTIVITE', idActivite: 1, nombrePlaces: 1, participants: ['A'], dateExperience: '2030-01-01T10:00:00' } }),
      req('Ancien jeton : ecriture MS6 refusee', 'POST', '/api/posts', { jeton: 'token_suspendu', attendu: [403], body: { titre: 'Test', contenu: 'Test' } }),
      req('Admin ne peut pas se suspendre lui-meme', 'PATCH', '/api/admin/utilisateurs/{{id_admin}}/statut', { jeton: 'token_admin', attendu: [400], body: { statut: 'SUSPENDU' } }),
    ]),
    dossier('7. Direct Access Grants desactive', [
      { name: 'Password grant refuse sur guidini-frontend', event: tests(null, 400, 401),
        request: { method: 'POST', header: [{ key: 'Content-Type', value: 'application/x-www-form-urlencoded' }], auth: { type: 'noauth' },
          url: '{{kc}}/realms/Guidini/protocol/openid-connect/token',
          body: { mode: 'urlencoded', urlencoded: [{ key: 'grant_type', value: 'password' }, { key: 'client_id', value: 'guidini-frontend' }, { key: 'username', value: 'x' }, { key: 'password', value: 'y' }] } } },
    ]),
    dossier('8. MS7', [
      req('Notifications sans jeton', 'GET', '/api/notifications', { attendu: [401] }),
      req('Notifications avec jeton', 'GET', '/api/notifications', { jeton: 'token_touriste' }),
      req('Reclamations : mes reclamations', 'GET', '/api/reclamations/mes-reclamations', { jeton: 'token_touriste' }),
    ]),
  ],
};
writeFileSync(new URL('./Guidini-Keycloak.postman_collection.json', import.meta.url), JSON.stringify(collection, null, 2));
writeFileSync(new URL('./Guidini-local.postman_environment.json', import.meta.url), JSON.stringify({
  name: 'Guidini - local', values: ['token_touriste', 'token_prestataire', 'token_admin', 'token_suspendu', 'id_autre', 'id_suspendu', 'id_admin']
    .map((key) => ({ key, value: '', enabled: true, type: key.startsWith('token') ? 'secret' : 'default' })), _postman_variable_scope: 'environment' }, null, 2));
