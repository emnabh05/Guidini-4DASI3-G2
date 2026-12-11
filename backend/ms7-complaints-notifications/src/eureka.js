export function enregistrerDansEureka(env, port) {
  const app = 'MS7-RECLAMATIONS-CONFLITS-NOTIFICATIONS';
  const host = env.MS7_ADVERTISED_HOST || '127.0.0.1';
  const instanceId = `${host}:${app}:${port}`;
  const base = new URL(env.EUREKA_SERVER_URL || 'http://localhost:8761/eureka/');
  base.pathname = base.pathname.replace(/\/?$/, '/');
  const appUrl = new URL(`apps/${app}`, base);
  const instanceUrl = `${appUrl}/${encodeURIComponent(instanceId)}`;
  const instance = {
    instanceId, app, hostName: host, ipAddr: host,
    port: { $: port, '@enabled': true },
    vipAddress: app.toLowerCase(),
    status: 'UP',
    homePageUrl: `http://${host}:${port}/`,
    statusPageUrl: `http://${host}:${port}/health`,
    healthCheckUrl: `http://${host}:${port}/health`,
    dataCenterInfo: { '@class': 'com.netflix.appinfo.InstanceInfo$DefaultDataCenterInfo', name: 'MyOwn' },
  };
  const appeler = (url, options) => fetch(url, { ...options, signal: AbortSignal.timeout(3000) });
  let inscrit = false;

  async function renouveler() {
    try {
      if (inscrit) {
        const reponse = await appeler(instanceUrl, { method: 'PUT' });
        if (reponse.ok) return;
        inscrit = false;
      }
      const reponse = await appeler(appUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ instance }),
      });
      inscrit = reponse.ok;
      if (!inscrit) console.warn(`Inscription Eureka différée (HTTP ${reponse.status}).`);
    } catch {
      console.warn('Eureka indisponible. Nouvelle tentative au prochain renouvellement.');
    }
  }

  let enCours = renouveler();
  const minuterie = setInterval(() => { enCours = renouveler(); }, 30_000);
  return async () => {
    clearInterval(minuterie);
    await enCours;
    if (inscrit) await appeler(instanceUrl, { method: 'DELETE' });
  };
}
