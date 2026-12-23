import { generateKeyPair, SignJWT } from 'jose';
import { creerVerificateur } from '../src/jetons.js';

export const ISSUER = 'http://localhost:8180/realms/Guidini';
export const AUDIENCE = 'guidini-api';

/** Émetteur de tokens de test (paire RSA locale) et vérificateur identique à celui de production. */
export async function creerEmetteur() {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const verificateur = creerVerificateur({ issuer: ISSUER, audience: AUDIENCE, cles: async () => publicKey });
  async function jeton({ id, role, ...surcharge } = {}, { issuer = ISSUER, audience = AUDIENCE, expiration = '2m', cle = privateKey } = {}) {
    const claims = { ...(id === undefined ? {} : { guidini_id: id }), ...(role ? { realm_access: { roles: [role] } } : {}), ...surcharge };
    return new SignJWT(claims).setProtectedHeader({ alg: 'RS256' }).setIssuer(issuer).setAudience(audience)
      .setSubject(`kc-${id}`).setIssuedAt().setExpirationTime(expiration).sign(cle);
  }
  return { verificateur, jeton, privateKey };
}
