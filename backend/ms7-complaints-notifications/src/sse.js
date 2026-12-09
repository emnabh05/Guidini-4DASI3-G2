export function creerFluxNotifications() {
  const connexions = new Map();

  function connecter(destinataire, expiration, res) {
    res.set({
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'X-Accel-Buffering': 'no',
    });
    res.flushHeaders();
    res.write(': connexion\n\n');

    const clients = connexions.get(destinataire) ?? new Set();
    const client = { res, expiration };
    connexions.set(destinataire, clients);
    clients.add(client);
    const minuterie = setInterval(() => {
      if (Date.now() >= expiration || !res.write(': heartbeat\n\n')) res.end();
    }, 15_000);
    res.once('close', () => {
      clearInterval(minuterie);
      clients.delete(client);
      if (!clients.size) connexions.delete(destinataire);
    });
  }

  function publier(destinataire, type, data) {
    const message = `event: ${type}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const { res, expiration } of connexions.get(destinataire) ?? []) {
      if (Date.now() >= expiration || !res.write(message)) res.end();
    }
  }

  function fermer() {
    for (const clients of connexions.values()) {
      for (const { res } of clients) res.end();
    }
  }

  return { connecter, publier, fermer };
}
