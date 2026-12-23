export const TYPES = ['RESERVATION', 'PAIEMENT', 'PRESTATION', 'ANNULATION', 'COMPORTEMENT', 'AUTRE'];
export const REFERENCES = ['RESERVATION', 'PRODUIT', 'OFFRE', 'MISSION'];
export const STATUTS = ['OUVERT', 'EN_MEDIATION', 'RESOLU', 'REJETE', 'RETIRE'];
const FINAUX = ['RESOLU', 'REJETE', 'RETIRE'];
const TAILLE_PAGE = 20;

const champs = `id, plaignant_id AS "plaignantId", plaignant_role AS "plaignantRole",
  defendeur_id AS "defendeurId", type, reference_type AS "referenceType", reference_id AS "referenceId",
  objet, description, statut, decision_admin AS "decisionAdmin", mediateur_id AS "mediateurId",
  cree_le AS "creeLe", maj_le AS "majLe"`;
const champsMessage = `id, auteur_id AS "auteurId", auteur_role AS "auteurRole", contenu, cree_le AS "creeLe"`;

const convertirIds = (ligne, ...champsId) => Object.fromEntries(Object.entries(ligne).map(
  ([cle, valeur]) => [cle, champsId.includes(cle) && valeur != null ? Number(valeur) : valeur],
));
const convertir = (ligne) => convertirIds(ligne, 'id', 'plaignantId', 'defendeurId', 'referenceId', 'mediateurId');

export function peutConsulter(conflit, acteur) {
  return conflit && (acteur.role === 'ADMIN' || conflit.plaignantId === acteur.id || conflit.defendeurId === acteur.id);
}

export function verifierAction(conflit, acteur, action, demande = {}) {
  if (!peutConsulter(conflit, acteur)) return 'introuvable';
  if (action === 'retirer' && conflit.plaignantId !== acteur.id) return 'interdit';
  if (action === 'administrer' && acteur.role !== 'ADMIN') return 'interdit';
  if (FINAUX.includes(conflit.statut)) return 'conflit';
  if (action !== 'administrer') return null;
  const { statut, decisionAdmin } = demande;
  if (statut === 'EN_MEDIATION' && conflit.statut === 'OUVERT') return null;
  if (conflit.statut !== 'EN_MEDIATION' || (statut && !['RESOLU', 'REJETE'].includes(statut))) return 'conflit';
  if (statut && !decisionAdmin) return 'decisionRequise';
  return null;
}

export function creerClientUtilisateursMs1(url = 'http://localhost:8081') {
  const base = new URL(url);
  // Le token de l'utilisateur est relayé : MS1 le revalide (aucun secret de service n'est partagé).
  return async (id, autorisation) => {
    const reponse = await fetch(new URL(`/api/utilisateurs/${id}`, base), {
      headers: autorisation ? { Authorization: autorisation } : {},
      signal: AbortSignal.timeout(3000), redirect: 'error',
    });
    if (reponse.status === 404) return false;
    if (!reponse.ok) throw new Error(`MS1 a répondu HTTP ${reponse.status}`);
    return true;
  };
}

export function creerDepotConflits(pool) {
  async function enTransaction(travail) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const resultat = await travail(client);
      await client.query('COMMIT');
      return resultat;
    } catch (erreur) {
      await client.query('ROLLBACK').catch(() => {});
      throw erreur;
    } finally {
      client.release();
    }
  }

  async function avecVerrou(id, acteur, action, demande, travail) {
    return enTransaction(async (client) => {
      const { rows } = await client.query(`SELECT ${champs} FROM conflits WHERE id = $1 FOR UPDATE`, [id]);
      const conflit = rows.length ? convertir(rows[0]) : null;
      const etat = verifierAction(conflit, acteur, action, demande);
      return etat ? { etat } : travail(client, conflit);
    });
  }

  async function historiser(client, id, ancien, nouveau, commentaire, auteurId) {
    const { rows } = await client.query(
      `INSERT INTO conflits_historique (conflit_id, ancien_statut, nouveau_statut, commentaire, auteur_id)
       VALUES ($1,$2,$3,$4,$5) RETURNING id`, [id, ancien, nouveau, commentaire, auteurId],
    );
    return rows[0].id;
  }

  return {
    async creer(donnees) {
      try {
        return await enTransaction(async (client) => {
          const { plaignantId, plaignantRole, defendeurId, type, referenceType, referenceId, objet, description } = donnees;
          const { rows } = await client.query(
            `INSERT INTO conflits (plaignant_id, plaignant_role, defendeur_id, type, reference_type, reference_id, objet, description)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING ${champs}`,
            [plaignantId, plaignantRole, defendeurId, type, referenceType, referenceId, objet, description],
          );
          const conflit = convertir(rows[0]);
          const evenementId = await historiser(client, conflit.id, null, conflit.statut, null, plaignantId);
          return { etat: 'ok', conflit, evenementId };
        });
      } catch (erreur) {
        if (erreur.code === '23505' && erreur.constraint === 'idx_conflits_actif_unique') return { etat: 'doublon' };
        throw erreur;
      }
    },

    async listerParPartie(id, role, page) {
      const { rows } = await pool.query(
        `SELECT ${champs} FROM conflits
         WHERE ($2::text IS DISTINCT FROM 'defendeur' AND plaignant_id = $1)
            OR ($2::text IS DISTINCT FROM 'plaignant' AND defendeur_id = $1)
         ORDER BY cree_le DESC, id DESC LIMIT ${TAILLE_PAGE} OFFSET $3`, [id, role ?? null, page * TAILLE_PAGE],
      );
      return rows.map(convertir);
    },

    async lister({ statut, type, page }) {
      const { rows } = await pool.query(
        `SELECT ${champs} FROM conflits WHERE ($1::text IS NULL OR statut = $1) AND ($2::text IS NULL OR type = $2)
         ORDER BY cree_le DESC, id DESC LIMIT ${TAILLE_PAGE} OFFSET $3`, [statut ?? null, type ?? null, page * TAILLE_PAGE],
      );
      return rows.map(convertir);
    },

    async trouver(id, acteur) {
      return enTransaction(async (client) => {
        const { rows } = await client.query(`SELECT ${champs} FROM conflits WHERE id = $1 FOR SHARE`, [id]);
        const conflit = rows.length ? convertir(rows[0]) : null;
        if (!peutConsulter(conflit, acteur)) return null;
        const messages = await client.query(
          `SELECT ${champsMessage} FROM conflits_messages WHERE conflit_id = $1 ORDER BY cree_le, id`, [id],
        );
        const historique = await client.query(
          `SELECT id, ancien_statut AS "ancienStatut", nouveau_statut AS "nouveauStatut", commentaire,
                  auteur_id AS "auteurId", cree_le AS "creeLe"
           FROM conflits_historique WHERE conflit_id = $1 ORDER BY cree_le, id`, [id],
        );
        return { ...conflit, messages: messages.rows.map((l) => convertirIds(l, 'id', 'auteurId')),
          historique: historique.rows.map((l) => convertirIds(l, 'id', 'auteurId')) };
      });
    },

    async ajouterMessage(id, acteur, contenu) {
      return avecVerrou(id, acteur, 'message', null, async (client, conflit) => {
        const { rows } = await client.query(
          `INSERT INTO conflits_messages (conflit_id, auteur_id, auteur_role, contenu)
           VALUES ($1,$2,$3,$4) RETURNING ${champsMessage}`, [id, acteur.id, acteur.role, contenu],
        );
        await client.query('UPDATE conflits SET maj_le = CURRENT_TIMESTAMP WHERE id = $1', [id]);
        return { etat: 'ok', conflit, message: convertirIds(rows[0], 'id', 'auteurId') };
      });
    },

    async modifier(id, acteur, action, demande = {}) {
      return avecVerrou(id, acteur, action, demande, async (client, conflit) => {
        const statut = action === 'retirer' ? 'RETIRE' : demande.statut ?? conflit.statut;
        const decision = demande.decisionAdmin ?? conflit.decisionAdmin;
        const mediateur = action === 'administrer' ? acteur.id : conflit.mediateurId;
        const { rows } = await client.query(
          `UPDATE conflits SET statut=$2, decision_admin=$3, mediateur_id=$4, maj_le=CURRENT_TIMESTAMP
           WHERE id=$1 RETURNING ${champs}`, [id, statut, decision, mediateur],
        );
        const evenementId = statut !== conflit.statut
          ? await historiser(client, id, conflit.statut, statut, demande.decisionAdmin ?? null, acteur.id) : null;
        return { etat: 'ok', conflit: convertir(rows[0]), evenementId };
      });
    },
  };
}
