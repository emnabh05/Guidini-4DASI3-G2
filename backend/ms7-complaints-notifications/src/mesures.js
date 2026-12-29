import client from 'prom-client';

/**
 * Mesures lues par Prometheus. Memes noms que Spring Boot (http_server_requests_seconds) :
 * les tableaux de bord Grafana servent ainsi pour les services Java et Node.
 */
export function creerMesures() {
  const registre = new client.Registry();
  client.collectDefaultMetrics({ register: registre });
  const requetes = new client.Histogram({
    name: 'http_server_requests_seconds',
    help: 'Duree des requetes HTTP',
    labelNames: ['method', 'uri', 'status'],
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [registre],
  });

  return {
    mesurer(req, res, next) {
      const fin = requetes.startTimer();
      res.on('finish', () => {
        // Un flux SSE reste ouvert des heures : ce n'est pas un temps de reponse.
        if (String(res.get('Content-Type')).startsWith('text/event-stream')) return;
        // Le modele de route, jamais l'URL : un identifiant par serie saturerait Prometheus.
        const uri = req.route ? req.baseUrl + req.route.path : 'AUTRE';
        fin({ method: req.method, uri, status: res.statusCode });
      });
      next();
    },
    async exposer(_req, res) {
      res.set('Content-Type', registre.contentType).send(await registre.metrics());
    },
  };
}
