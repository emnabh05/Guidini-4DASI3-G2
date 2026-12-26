import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import pg from 'pg';
import { creerAnnuaireAdministrateurs, idsAdministrateursConfigures } from './administrateurs.js';
import { creerConsommateur } from './consumer.js';
import { creerClientUtilisateursMs1, creerDepotConflits } from './conflits.js';
import { enregistrerDansEureka } from './eureka.js';
import { creerApplication } from './http.js';
import { creerControleStatut, verificateurDepuisEnv } from './jetons.js';
import { creerAnnuaireMessagerie, creerClientStream } from './messagerie.js';
import { creerDepotNotifications } from './notifications.js';
import { creerDepotReclamations } from './reclamations.js';
import { creerFluxNotifications } from './sse.js';

const env = process.env;
// Sprint 8 : plus de JWT_SECRET partagé ; les tokens Keycloak sont vérifiés par signature (JWKS), issuer et audience.
const verificateur = verificateurDepuisEnv(env);
const statutCompte = creerControleStatut(env.MS1_URL || 'http://localhost:8081');

// Champs passés séparément : avec connectionString, pg ignorait MS7_DB_PASSWORD quand l'URL n'en contenait pas.
const urlBase = new URL(env.MS7_DB_URL || 'postgresql://localhost:5432/guidini_ms7');
const pool = new pg.Pool({
  host: urlBase.hostname,
  port: Number(urlBase.port || 5432),
  database: decodeURIComponent(urlBase.pathname.slice(1)),
  user: env.MS7_DB_USER || decodeURIComponent(urlBase.username) || 'postgres',
  password: env.MS7_DB_PASSWORD || decodeURIComponent(urlBase.password),
  ssl: urlBase.searchParams.get('sslmode') === 'require' ? true : undefined,
  connectionTimeoutMillis: 5000,
  query_timeout: 5000,
});
pool.on('error', (erreur) => console.error('Connexion PostgreSQL interrompue :', erreur.code || erreur.name));

const notifications = creerDepotNotifications(pool);
const reclamations = creerDepotReclamations(pool);
const conflits = creerDepotConflits(pool);
const existeUtilisateur = creerClientUtilisateursMs1(env.MS1_URL || undefined);
const flux = creerFluxNotifications();
const administrateurs = creerAnnuaireAdministrateurs(idsAdministrateursConfigures(env.MS7_ADMIN_IDS));
const messagerie = {
  stream: creerClientStream({ cle: env.STREAM_API_KEY, secret: env.STREAM_API_SECRET }),
  annuaire: creerAnnuaireMessagerie({ administrateurs, ms1Url: env.MS1_URL || 'http://localhost:8081',
    ms2Url: env.MS2_URL || 'http://localhost:8082' }),
};
const consumer = creerConsommateur(env, notifications, flux, administrateurs);
let serveur;
let quitterEureka;
let arret;

function fermer() {
  if (!arret) {
    flux.fermer();
    const taches = [consumer.arreter()];
    if (quitterEureka) taches.push(quitterEureka());
    if (serveur) taches.push(new Promise((resolve) => serveur.close(resolve)));
    arret = Promise.allSettled(taches).then(() => pool.end());
  }
  return arret;
}

for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void fermer());
consumer.surArretInattendu((erreur) => {
  console.error('Consommateur Kafka arrêté :', erreur.name);
  process.exitCode = 1;
  void fermer();
});

try {
  await pool.query(await readFile(new URL('./schema.sql', import.meta.url), 'utf8'));
  await consumer.demarrer();
  serveur = creerApplication(notifications, verificateur, flux, { reclamations, conflits, messagerie, existeUtilisateur, statutCompte, administrateurs })
    .listen(Number(env.PORT || 8087));
  await once(serveur, 'listening');
  quitterEureka = enregistrerDansEureka(env, serveur.address().port);
  console.log(`MS7 écoute sur le port ${serveur.address().port}.`);
} catch (erreur) {
  console.error('MS7 ne peut pas démarrer :', erreur.code || erreur.name);
  process.exitCode = 1;
  await fermer();
}
