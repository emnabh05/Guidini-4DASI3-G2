import { randomUUID } from 'node:crypto';
import { SignJWT } from 'jose';

/**
 * Messagerie et appels : MS7 ne stocke aucun message, il s'appuie sur l'API externe Stream (getstream.io).
 * Le secret reste dans MS7. Le navigateur reçoit un jeton personnel d'une heure et la clé publique.
 */
const CHAT = 'https://chat.stream-io-api.com/api/v2';
const VIDEO = 'https://video.stream-io-api.com/api/v2/video';
const DUREE_JETON_S = 3600;
export const TYPE_CONVERSATION = 'messaging';
export const TYPE_APPEL = 'audio_call';
export const TYPE_APPEL_VIDEO = 'default';

export const idStream = (id) => `u${id}`;
/** Une seule conversation par paire de comptes, quel que soit celui qui l'ouvre. */
export const idConversation = (a, b) => `direct-${Math.min(a, b)}-${Math.max(a, b)}`;
export function participants(conversationId) {
  const ids = /^direct-([1-9]\d{0,15})-([1-9]\d{0,15})$/.exec(conversationId)?.slice(1).map(Number);
  return ids && ids[0] < ids[1] ? ids : null;
}

/** Une clé absente désactive la messagerie sans empêcher MS7 de démarrer. */
export function creerClientStream({ cle, secret, fetchImpl = fetch }) {
  if (!cle || !secret) return null;
  const cleSignature = new TextEncoder().encode(secret);
  const signer = (claims) => new SignJWT(claims).setProtectedHeader({ alg: 'HS256', typ: 'JWT' });

  async function appeler(methode, url, corps) {
    const adresse = new URL(url);
    adresse.searchParams.set('api_key', cle);
    const reponse = await fetchImpl(adresse, {
      method: methode, body: corps && JSON.stringify(corps), signal: AbortSignal.timeout(8000),
      headers: { Authorization: await signer({ server: true }).sign(cleSignature), 'stream-auth-type': 'jwt',
        'Content-Type': 'application/json' },
    });
    const donnees = await reponse.json().catch(() => ({}));
    if (!reponse.ok) {
      throw Object.assign(new Error('Stream a refusé la demande'), { code: `STREAM_${reponse.status}_${donnees.code ?? ''}` });
    }
    return donnees;
  }

  /**
   * Par défaut, Stream laisse chaque compte écrire à n'importe qui, chercher tous les noms et changer le sien.
   * On retire ces droits : seul MS7 crée les conversations et les appels, après contrôle. Les membres gardent les leurs.
   */
  async function configurer() {
    const { app } = await appeler('GET', `${CHAT}/app`);
    const aucun = { user: [], guest: [], anonymous: [] };
    await appeler('PATCH', `${CHAT}/app`, { grants: { ...aucun, user: ['mute-user', 'flag-user'] } });
    for (const type of Object.keys(app.channel_configs ?? { [TYPE_CONVERSATION]: null })) {
      const actuel = await appeler('GET', `${CHAT}/chat/channeltypes/${type}`);
      await appeler('PUT', `${CHAT}/chat/channeltypes/${type}`, {
        automod: actuel.automod, automod_behavior: actuel.automod_behavior, max_message_length: actuel.max_message_length,
        grants: aucun,
      });
    }
    const appel = ['read-call', 'join-call', 'send-audio', 'end-call'];
    const droitsAppel = { [TYPE_APPEL]: appel, [TYPE_APPEL_VIDEO]: [...appel, 'send-video'] };
    const { call_types: types } = await appeler('GET', `${VIDEO}/calltypes`);
    for (const type of Object.keys(types)) {
      await appeler('PUT', `${VIDEO}/calltypes/${type}`, { grants: { user: [], guest: [],
        call_member: droitsAppel[type] ?? [] } });
    }
  }

  let configuration;
  /** Fait une fois par démarrage ; un échec est retenté à la demande suivante. */
  function pret() {
    configuration ??= configurer().catch((erreur) => { configuration = undefined; throw erreur; });
    return configuration;
  }

  return {
    cle,
    pret,
    jeton(id) {
      const maintenant = Math.floor(Date.now() / 1000);
      return signer({ user_id: idStream(id) }).setIssuedAt(maintenant - 5).setExpirationTime(maintenant + DUREE_JETON_S)
        .sign(cleSignature);
    },
    async enregistrer(profils) {
      await appeler('POST', `${CHAT}/users`, { users: Object.fromEntries(profils.map(({ id, nom, role }) =>
        [idStream(id), { id: idStream(id), name: nom, custom: { profil: role } }])) });
    },
    async conversationExiste(id) {
      const { channels } = await appeler('POST', `${CHAT}/chat/channels`, {
        filter_conditions: { cid: `${TYPE_CONVERSATION}:${id}` }, limit: 1, state: false, watch: false, presence: false,
      });
      return channels.length > 0;
    },
    async ouvrirConversation(auteurId, destinataireId) {
      const id = idConversation(auteurId, destinataireId);
      await appeler('POST', `${CHAT}/chat/channels/${TYPE_CONVERSATION}/${id}/query`, {
        data: { created_by_id: idStream(auteurId), members: [auteurId, destinataireId].map((m) => ({ user_id: idStream(m) })) },
      });
      return id;
    },
    /** L'appel est créé sans sonner : c'est l'appelant, une fois son micro prêt, qui fait sonner l'autre membre. */
    async creerAppel(auteurId, destinataireId, video = false) {
      const id = randomUUID();
      const type = video ? TYPE_APPEL_VIDEO : TYPE_APPEL;
      await appeler('POST', `${VIDEO}/call/${type}/${id}`, {
        data: { created_by_id: idStream(auteurId), members: [auteurId, destinataireId].map((m) => ({ user_id: idStream(m) })) },
      });
      return { type, id };
    },
  };
}

/**
 * Comptes joignables, lus dans MS1 avec le jeton de l'utilisateur (MS1 le revalide), et agences lues dans le catalogue
 * public de MS2, guides et chauffeurs lus dans la recherche publique de MS1. Seuls le nom, le rôle et le statut sont gardés, `ttlMs`.
 */
export function creerAnnuaireMessagerie({ ms1Url, ms2Url, administrateurs, ttlMs = 300_000, fetchImpl = fetch }) {
  const cache = new Map();

  async function lire(base, chemin, autorisation) {
    const reponse = await fetchImpl(new URL(chemin, base), {
      headers: autorisation ? { Authorization: autorisation } : {}, signal: AbortSignal.timeout(3000), redirect: 'error',
    });
    if (reponse.status === 404) return null;
    if (!reponse.ok) throw Object.assign(new Error('Service indisponible'), { code: `HTTP_${reponse.status}` });
    return reponse.json();
  }

  async function versProfil(compte, autorisation) {
    const id = Number(compte.idUtilisateur);
    let nom = [compte.prenom, compte.nom].filter(Boolean).join(' ').trim();
    if (compte.role === 'PRESTATAIRE') {
      const agence = await lire(ms1Url, `/api/utilisateurs/${id}/prestataire`, autorisation).catch(() => null);
      nom = agence?.raisonSociale?.trim() || nom;
    }
    const profil = { id, nom: nom || `Compte ${id}`, role: compte.role, statut: compte.statut };
    if (cache.size > 5000) cache.clear();
    cache.set(id, { profil, expiration: Date.now() + ttlMs });
    return profil;
  }

  const enCache = (id) => {
    const entree = cache.get(id);
    return entree?.expiration > Date.now() ? entree.profil : null;
  };

  async function trouver(id, autorisation) {
    const connu = enCache(id);
    if (connu) return connu;
    const compte = await lire(ms1Url, `/api/utilisateurs/${id}`, autorisation);
    return compte && versProfil(compte, autorisation);
  }

  return {
    trouver,
    async lister(moi, autorisation) {
      let profils;
      if (moi.role === 'ADMIN') {
        const comptes = await lire(ms1Url, '/api/utilisateurs', autorisation) ?? [];
        profils = await Promise.all(comptes.map((c) => enCache(Number(c.idUtilisateur)) ?? versProfil(c, autorisation)));
      } else {
        const ids = new Set(await administrateurs.lister());
        if (moi.role === 'TOURISTE') {
          const produits = await lire(ms2Url, '/api/produits').catch(() => null);
          for (const p of produits ?? []) if (Number.isSafeInteger(p.proprietaireId)) ids.add(p.proprietaireId);
        }
        if (moi.role === 'TOURISTE' || moi.role === 'PRESTATAIRE') {
          const professionnels = await lire(ms1Url, '/api/professionnels').catch(() => null);
          for (const p of professionnels ?? []) if (Number.isSafeInteger(p.idUtilisateur)) ids.add(p.idUtilisateur);
        }
        profils = await Promise.all([...ids].map((id) => trouver(id, autorisation).catch(() => null)));
      }
      return profils.filter((p) => p && p.id !== moi.id && p.statut === 'ACTIF' && peutOuvrir(moi, p))
        .map(({ id, nom, role }) => ({ id, nom, role })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    },
  };
}

/** Qui peut ouvrir une conversation. Personne ne démarche un touriste : on lui répond. */
export function peutOuvrir(moi, autre) {
  if (moi.id === autre.id) return false;
  if (moi.role === 'ADMIN' || autre.role === 'ADMIN') return true;
  const joignables = { TOURISTE: ['PRESTATAIRE', 'GUIDE', 'CHAUFFEUR'], PRESTATAIRE: ['GUIDE', 'CHAUFFEUR'] };
  return joignables[moi.role]?.includes(autre.role) ?? false;
}
