/**
 * DEVELOPPEMENT UNIQUEMENT : cree dans Keycloak des comptes de test (un par profil metier) via le compte de service
 * guidini-ms1-admin. Les identifiants guidini_id (9001..9007) sont fictifs ; la liaison avec les lignes MySQL de MS1
 * est faite plus tard par MS1. Les mots de passe ne sont jamais ecrits dans le depot.
 *
 * Variables d'environnement :
 *   KEYCLOAK_ADMIN_CLIENT_SECRET   secret du client guidini-ms1-admin (console Keycloak -> Clients -> Credentials)
 *   DEV_USER_PASSWORD              mot de passe commun des comptes de test (8 caracteres minimum)
 *   KEYCLOAK_URL                   facultatif, defaut http://localhost:8180
 * Usage : node keycloak/scripts/create-dev-users.mjs
 */
const base = process.env.KEYCLOAK_URL ?? 'http://localhost:8180';
const secret = process.env.KEYCLOAK_ADMIN_CLIENT_SECRET;
const motDePasse = process.env.DEV_USER_PASSWORD;
if (!secret || !motDePasse || motDePasse.length < 8) {
  console.error('Definissez KEYCLOAK_ADMIN_CLIENT_SECRET et DEV_USER_PASSWORD (8 caracteres minimum).');
  process.exit(1);
}

const COMPTES = [
  { id: 9001, email: 'touriste@dev.guidini.test', role: 'TOURISTE', nom: 'Touriste', activer: true },
  { id: 9002, email: 'prestataire.actif@dev.guidini.test', role: 'PRESTATAIRE', nom: 'Prestataire actif', activer: true },
  // En attente de validation par l'admin : peut se connecter (depot des documents) mais ne doit rien pouvoir faire de metier.
  { id: 9003, email: 'prestataire.attente@dev.guidini.test', role: 'PRESTATAIRE', nom: 'Prestataire en attente', activer: true },
  // Compte suspendu : desactive dans Keycloak, aucun jeton ne peut etre obtenu ni renouvele.
  { id: 9004, email: 'prestataire.suspendu@dev.guidini.test', role: 'PRESTATAIRE', nom: 'Prestataire suspendu', activer: false },
  { id: 9005, email: 'guide@dev.guidini.test', role: 'GUIDE', nom: 'Guide', activer: true },
  { id: 9006, email: 'chauffeur@dev.guidini.test', role: 'CHAUFFEUR', nom: 'Chauffeur', activer: true },
  { id: 9007, email: 'admin@dev.guidini.test', role: 'ADMIN', nom: 'Admin', activer: true },
];

const jeton = (await (await fetch(`${base}/realms/Guidini/protocol/openid-connect/token`, {
  method: 'POST',
  body: new URLSearchParams({ grant_type: 'client_credentials', client_id: 'guidini-ms1-admin', client_secret: secret }),
})).json()).access_token;
if (!jeton) { console.error('Jeton du compte de service refuse : verifiez le secret.'); process.exit(1); }

const api = async (chemin, init = {}) => {
  const r = await fetch(`${base}/admin/realms/Guidini${chemin}`, {
    ...init, headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' } });
  return { statut: r.status, localisation: r.headers.get('location'), corps: r.status === 204 ? null : await r.json().catch(() => null) };
};

for (const c of COMPTES) {
  const existant = (await api(`/users?username=${encodeURIComponent(c.email)}&exact=true`)).corps?.[0];
  let uid = existant?.id;
  if (!uid) {
    const cree = await api('/users', { method: 'POST', body: JSON.stringify({
      username: c.email, email: c.email, firstName: c.nom, lastName: 'Dev', enabled: c.activer, emailVerified: true,
      attributes: { guidini_id: [String(c.id)] },
      credentials: [{ type: 'password', value: motDePasse, temporary: false }] }) });
    if (cree.statut !== 201) { console.error(`${c.email} : echec (${cree.statut})`); continue; }
    uid = cree.localisation.split('/').pop();
  }
  const role = (await api(`/roles/${c.role}`)).corps;
  await api(`/users/${uid}/role-mappings/realm`, { method: 'POST', body: JSON.stringify([role]) });
  console.log(`${existant ? 'existe deja' : 'cree'} : ${c.email}  ${c.role}  guidini_id=${c.id}  ${c.activer ? 'actif' : 'DESACTIVE'}`);
}
