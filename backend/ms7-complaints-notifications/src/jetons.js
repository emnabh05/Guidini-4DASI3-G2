import { createRemoteJWKSet, jwtVerify } from 'jose';

/** Rôles métier Guidini, du plus puissant au moins puissant (offline_access, uma_authorization… sont ignorés). */
const PRIORITE = ['ADMIN', 'PRESTATAIRE', 'GUIDE', 'CHAUFFEUR', 'TOURISTE'];

/**
 * Vérifie un access token Keycloak : signature RS256 (clés publiques du JWKS, mises en cache), issuer, audience,
 * expiration. Retourne { utilisateurId (claim guidini_id), role (le plus puissant), roles, expiration (ms) } ou lève
 * une erreur. `cles` : fonction jose de résolution de clé (JWKS distant en production, clé locale dans les tests).
 */
export function creerVerificateur({ issuer, audience, cles }) {
  return async (token) => {
    const { payload } = await jwtVerify(token, cles, { issuer, audience, algorithms: ['RS256'] });
    const id = payload.guidini_id;
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isFinite(payload.exp)) throw new Error('claims invalides');
    const roles = (payload.realm_access?.roles ?? []).filter((r) => PRIORITE.includes(r));
    return {
      utilisateurId: id, sub: payload.sub, roles,
      role: PRIORITE.find((r) => roles.includes(r)) ?? null,
      expiration: payload.exp * 1000,
    };
  };
}

/** Configuration de production : JWKS distant de Keycloak (l'indisponibilité de Keycloak n'empêche pas le démarrage). */
export function verificateurDepuisEnv(env) {
  const issuer = env.KEYCLOAK_ISSUER_URI || 'http://localhost:8180/realms/Guidini';
  const jwksUri = env.KEYCLOAK_JWK_SET_URI || `${issuer}/protocol/openid-connect/certs`;
  return creerVerificateur({
    issuer, audience: env.GUIDINI_API_AUDIENCE || 'guidini-api',
    cles: createRemoteJWKSet(new URL(jwksUri), { cooldownDuration: 30_000, cacheMaxAge: 600_000 }),
  });
}

/**
 * Un token reste valide jusqu'à son expiration même si le compte est suspendu : pour les écritures, MS1 (qui fait foi
 * sur le statut) est interrogé avec le token de l'utilisateur ; résultat gardé `ttlMs`. Refus si MS1 ne répond pas.
 */
export function creerControleStatut(ms1Url, { ttlMs = 30_000, fetchImpl = fetch } = {}) {
  const cache = new Map();
  return async (token, identite) => {
    const entree = cache.get(identite.sub);
    if (entree && entree.expiration > Date.now()) return entree.statut;
    const reponse = await fetchImpl(`${ms1Url}/api/utilisateurs/me`, {
      headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(3000),
    });
    if (reponse.status === 403) return 'REFUSE';
    if (!reponse.ok) throw new Error('MS1 indisponible');
    const compte = await reponse.json();
    const statut = compte.idUtilisateur === identite.utilisateurId ? compte.statut : 'REFUSE';
    if (cache.size > 10_000) cache.clear();
    cache.set(identite.sub, { statut, expiration: Date.now() + ttlMs });
    return statut;
  };
}
