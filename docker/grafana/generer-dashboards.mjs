// Genere les tableaux de bord Grafana : node docker/grafana/generer-dashboards.mjs
import { writeFileSync } from 'node:fs';

const SERVICES = [
  { id: 'ms1-users', titre: 'MS1 - Utilisateurs', bd: true },
  { id: 'ms2-produit-offre-touristique', titre: 'MS2 - Produits et offres', bd: true },
  { id: 'ms3-reservations-payments', titre: 'MS3 - Réservations et paiements', bd: true },
  { id: 'ms4-missions-offers', titre: 'MS4 - Missions et offres', bd: true },
  { id: 'ms5-ai-recommendations', titre: 'MS5 - Recommandation IA', bd: true, ia: true },
  { id: 'ms6-posts', titre: 'MS6 - Publications', bd: true },
  { id: 'ms7-complaints-notifications', titre: 'MS7 - Réclamations et notifications', node: true },
  { id: 'api-gateway', titre: 'API Gateway', gateway: true },
  { id: 'eureka-server', titre: 'Eureka' },
];

const BLEU = '#338ced', ORANGE = '#e76624', AQUA = '#00a888';
const BON = '#0aac23', ATTENTION = '#fbb315', CRITIQUE = '#dc3c3d';
const source = { type: 'prometheus', uid: 'prometheus' };

const requete = (expr, legendFormat = '', extra = {}) => ({ datasource: source, expr, legendFormat, ...extra });
const instant = (expr, legende) => requete(expr, legende, { instant: true, range: false });
const couleur = (nom, valeur) => ({ matcher: { id: 'byName', options: nom }, properties: [{ id: 'color', value: { mode: 'fixed', fixedColor: valeur } }] });
const seuils = (...etapes) => ({ mode: 'absolute', steps: etapes.map(([color, value]) => ({ color, value })) });

/** Place les panneaux de gauche a droite sur une grille de 24 colonnes. */
function tableau(uid, title, panneaux) {
  let x = 0, y = 0, hauteur = 0;
  const panels = panneaux.map(({ w, h, ...p }, i) => {
    if (x + w > 24) { x = 0; y += hauteur; hauteur = 0; }
    const place = { id: i + 1, gridPos: { x, y, w, h }, datasource: source, ...p };
    x += w;
    hauteur = Math.max(hauteur, h);
    return { ...place, targets: p.targets?.map((t, n) => ({ refId: String.fromCharCode(65 + n), ...t })) };
  });
  return { uid, title, tags: ['guidini'], timezone: 'browser', schemaVersion: 41, editable: true, refresh: '10s',
    time: { from: 'now-30m', to: 'now' }, templating: { list: [] }, annotations: { list: [] },
    links: [{ type: 'dashboards', title: 'Autres services', tags: ['guidini'], asDropdown: true, keepTime: true }], panels };
}

const titre = (title) => ({ type: 'row', title, w: 24, h: 1, collapsed: false, panels: [] });
const chiffre = (title, expr, { unit = 'short', decimals, seuil = seuils([BLEU, null]), mappings = [], w = 6 } = {}) => ({
  type: 'stat', title, w, h: 4, targets: [instant(expr)],
  fieldConfig: { defaults: { unit, decimals, noValue: 'Aucun trafic', thresholds: seuil, mappings, color: { mode: 'thresholds' } }, overrides: [] },
  options: { colorMode: 'value', graphMode: 'none', text: { valueSize: 32 }, reduceOptions: { calcs: ['lastNotNull'] } } });
const courbe = (title, targets, { unit = 'short', couleurs = {}, description, w = 12 } = {}) => ({
  type: 'timeseries', title, description, w, h: 8, targets,
  fieldConfig: { defaults: { unit, min: 0, noValue: 'Aucun trafic', color: { mode: 'fixed', fixedColor: BLEU }, custom: { lineWidth: 2, fillOpacity: 0, showPoints: 'never', spanNulls: true } },
    overrides: Object.entries(couleurs).map(([n, c]) => couleur(n, c)) },
  options: { legend: { showLegend: targets.length > 1, displayMode: 'list', placement: 'bottom' }, tooltip: { mode: 'multi', sort: 'desc' } } });
const barres = (title, expr, legende, { unit = 'short', description, w = 12, h = 8 } = {}) => ({
  type: 'bargauge', title, description, w, h, targets: [instant(expr, legende)],
  fieldConfig: { defaults: { unit, min: 0, noValue: 'Rien à afficher', color: { mode: 'fixed', fixedColor: BLEU } }, overrides: [] },
  options: { orientation: 'horizontal', text: { titleSize: 13, valueSize: 13 }, displayMode: 'basic', valueMode: 'text', showUnfilled: false, reduceOptions: { calcs: ['lastNotNull'] } } });

const EN_LIGNE = { mappings: [{ type: 'value', options: { 0: { text: 'ARRÊTÉ', color: CRITIQUE }, 1: { text: 'EN LIGNE', color: BON } } }], seuil: seuils([CRITIQUE, null], [BON, 1]) };
const SEUIL_ERREURS = seuils([BON, null], [ATTENTION, 0.01], [CRITIQUE, 0.05]);
const SEUIL_TEMPS = seuils([BON, null], [ATTENTION, 1], [CRITIQUE, 3]);

function service({ id, titre: nom, node, bd, ia, gateway }) {
  // La gateway mesure les appels relayes ; les autres services, les appels recus.
  const mesure = gateway ? 'spring_cloud_gateway_requests_seconds' : 'http_server_requests_seconds';
  const route = gateway ? 'routeId' : 'uri';
  const statut = gateway ? 'httpStatusCode' : 'status';
  const s = `service="${id}"`;
  const f = gateway ? s : `${s},uri!~"/actuator.*|/health"`;
  const debit = (filtre = '') => `sum(rate(${mesure}_count{${f}${filtre}}[2m]))`;
  const ligne = (filtre) => `${debit(filtre)} or vector(0)`;
  const quantile = (q) => `histogram_quantile(${q}, sum by (le) (rate(${mesure}_bucket{${f}}[5m])))`;

  const p = [
    chiffre('État', `up{${s}}`, EN_LIGNE),
    chiffre('Requêtes par minute', `60 * (${debit()} or vector(0))`, { decimals: 1 }),
    chiffre('Erreurs serveur (5xx)', `(${debit(`,${statut}=~"5.."`)} or vector(0)) / (${debit()} > 0) or vector(0)`, { unit: 'percentunit', decimals: 1, seuil: SEUIL_ERREURS }),
    chiffre('Temps de réponse p95', quantile(0.95), { unit: 's', decimals: 2, seuil: SEUIL_TEMPS }),
    titre('Trafic'),
    courbe('Requêtes par seconde, par résultat', [
      requete(ligne(`,${statut}=~"[23].."`), 'Succès'), requete(ligne(`,${statut}=~"4.."`), 'Erreur client (4xx)'), requete(ligne(`,${statut}=~"5.."`), 'Erreur serveur (5xx)')],
    { unit: 'reqps', couleurs: { 'Succès': BON, 'Erreur client (4xx)': ATTENTION, 'Erreur serveur (5xx)': CRITIQUE } }),
    courbe('Temps de réponse', [requete(quantile(0.5), 'Médiane'), requete(quantile(0.95), 'p95')],
      { unit: 's', couleurs: { 'Médiane': BLEU, p95: ORANGE }, description: 'p95 : 95 % des requêtes sont plus rapides que cette valeur.' }),
    barres(gateway ? 'Services les plus appelés (depuis le démarrage)' : 'Routes les plus appelées (depuis le démarrage)', `topk(8, sum by (${route}) (${mesure}_count{${f}}) > 0)`, `{{${route}}}`, { unit: 'short' }),
    barres(gateway ? 'Services les plus lents (moyenne)' : 'Routes les plus lentes (moyenne)',
      `topk(8, sum by (${route}) (${mesure}_sum{${f}}) / (sum by (${route}) (${mesure}_count{${f}}) > 0))`, `{{${route}}}`, { unit: 's' }),
  ];

  if (ia) p.push(
    titre('Assistant IA'),
    barres('Réponses de l’assistant, par origine', `sum by (source) (ms5_assistant_reponses_total{${s}})`, '{{source}}',
      { w: 8, description: 'IA : modèle Ollama. SECOURS : moteur de score, sans IA. GUIDE : réponses écrites sur Guidini.' }),
    courbe('Temps moyen de réponse d’Ollama', [requete(`rate(ms5_ia_duree_seconds_sum{${s}}[5m]) / (rate(ms5_ia_duree_seconds_count{${s}}[5m]) > 0)`, 'Ollama')], { unit: 's', w: 8 }),
    courbe('Événements Kafka reçus', [requete(`sum(rate(kafka_consumer_fetch_manager_records_consumed_total{${s}}[5m]))`, 'Événements par seconde')], { unit: 'cps', w: 8 }));

  p.push(titre('Ressources'));
  if (node) p.push(
    courbe('Mémoire', [requete(`process_resident_memory_bytes{${s}}`, 'Processus'), requete(`nodejs_heap_size_used_bytes{${s}}`, 'Heap JavaScript')],
      { unit: 'bytes', w: 8, couleurs: { Processus: BLEU, 'Heap JavaScript': ORANGE } }),
    courbe('Processeur (part d’un cœur)', [requete(`rate(process_cpu_seconds_total{${s}}[2m])`, 'CPU')], { unit: 'percentunit', w: 8 }),
    courbe('Retard de la boucle d’événements (p99)', [requete(`nodejs_eventloop_lag_p99_seconds{${s}}`, 'Retard')], { unit: 's', w: 8 }));
  else {
    p.push(
      courbe('Mémoire Java (heap)', [requete(`sum(jvm_memory_used_bytes{${s},area="heap"})`, 'Utilisée'), requete(`sum(jvm_memory_max_bytes{${s},area="heap"} > 0)`, 'Maximum')],
        { unit: 'bytes', couleurs: { 'Utilisée': BLEU, Maximum: ORANGE } }),
      courbe('Processeur', [requete(`process_cpu_usage{${s}}`, 'CPU')], { unit: 'percentunit', description: 'Part de tous les cœurs disponibles.' }),
      courbe('Erreurs dans les logs, par minute', [requete(`60 * sum(rate(logback_events_total{${s},level="error"}[2m]))`, 'Erreurs')], { w: bd ? 12 : 24 }));
    if (bd) p.push(courbe('Connexions à la base de données', [requete(`sum(hikaricp_connections_active{${s}})`, 'Actives'), requete(`sum(hikaricp_connections_idle{${s}})`, 'Libres'), requete(`sum(hikaricp_connections_pending{${s}})`, 'En attente')],
      { couleurs: { Actives: BLEU, Libres: AQUA, 'En attente': ORANGE } }));
  }
  return tableau(id, nom, p);
}

const parService = (expr) => `sort_desc(sum by (service) (${expr}))`;
const trafic = 'http_server_requests_seconds_count{uri!~"/actuator.*|/health"';
const vueEnsemble = tableau('guidini-accueil', 'Guidini - Vue d’ensemble', [
  ...SERVICES.map(({ id, titre: nom }) => ({ ...chiffre(nom, `up{service="${id}"}`, { ...EN_LIGNE, w: 8 }),
    links: [{ title: 'Ouvrir le tableau de bord', url: `/d/${id}` }] })),
  titre('Comparaison des services'),
  barres('Requêtes reçues (depuis le démarrage)', parService(`${trafic}}`), '{{service}}', { h: 10 }),
  barres('Erreurs serveur (depuis le démarrage)', parService(`${trafic},status=~"5.."}`), '{{service}}', { h: 10, description: 'Vide : aucune erreur 5xx.' }),
  barres('Mémoire utilisée (heap Java ou processus Node)', parService('jvm_memory_used_bytes{area="heap"} or process_resident_memory_bytes{job="node"}'), '{{service}}', { unit: 'bytes', h: 10 }),
  barres('Démarré depuis', 'sort_desc(time() - process_start_time_seconds{service!=""})', '{{service}}', { unit: 's', h: 10 }),
]);

for (const t of [vueEnsemble, ...SERVICES.map(service)])
  writeFileSync(new URL(`./dashboards/${t.uid}.json`, import.meta.url), JSON.stringify(t, null, 2) + '\n');
