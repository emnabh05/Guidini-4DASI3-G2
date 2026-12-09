import { readFile } from 'node:fs/promises';
import { once } from 'node:events';
import pg from 'pg';
import { creerConsommateur } from './consumer.js';
import { enregistrerDansEureka } from './eureka.js';
import { creerApplication } from './http.js';
import { creerDepotNotifications } from './notifications.js';
import { creerFluxNotifications } from './sse.js';

const env = process.env;
const secret = env.JWT_SECRET || '';
if (Buffer.byteLength(secret, 'utf8') < 32) {
  throw new Error('Définissez JWT_SECRET avec la même clé que MS1 (32 octets minimum).');
}

const pool = new pg.Pool({
  connectionString: env.MS7_DB_URL || 'postgresql://localhost:5432/guidini_ms7',
  user: env.MS7_DB_USER || 'postgres',
  password: env.MS7_DB_PASSWORD || '',
  connectionTimeoutMillis: 5000,
  query_timeout: 5000,
});
pool.on('error', (erreur) => console.error('Connexion PostgreSQL interrompue :', erreur.code || erreur.name));

const notifications = creerDepotNotifications(pool);
const flux = creerFluxNotifications();
const consumer = creerConsommateur(env, notifications, flux);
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
  serveur = creerApplication(notifications, secret, flux).listen(Number(env.PORT || 8087));
  await once(serveur, 'listening');
  quitterEureka = enregistrerDansEureka(env, serveur.address().port);
  console.log(`MS7 écoute sur le port ${serveur.address().port}.`);
} catch (erreur) {
  console.error('MS7 ne peut pas démarrer :', erreur.code || erreur.name);
  process.exitCode = 1;
  await fermer();
}
