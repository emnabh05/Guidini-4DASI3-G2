export const STATUTS = ['OUVERTE', 'EN_COURS', 'RESOLUE', 'REJETEE', 'ANNULEE'];
export const PRIORITES = ['BASSE', 'NORMALE', 'HAUTE'];
export const MAX_PIECES = 3;
export const CATEGORIES = ['RESERVATION', 'PAIEMENT', 'PRODUIT', 'OFFRE', 'MISSION', 'COMPTE', 'AUTRE'];
export const TAILLE_PAGE = 20;

const champs = `id, auteur_id AS "auteurId", auteur_role AS "auteurRole", sujet, description, categorie, priorite, concerne, statut,
                reponse, traitee_par AS "traiteePar", cree_le AS "creeLe", maj_le AS "majLe"`;

const reclamation = (row) => ({ ...row, id: Number(row.id), auteurId: Number(row.auteurId),
  traiteePar: row.traiteePar == null ? null : Number(row.traiteePar) });

export function creerDepotReclamations(pool) {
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

  return {
    async creer({ auteurId, auteurRole, sujet, description, categorie, priorite = 'NORMALE', concerne = null }) {
      return enTransaction(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO reclamations (auteur_id, auteur_role, sujet, description, categorie, priorite, concerne)
           VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING ${champs}`,
          [auteurId, auteurRole, sujet, description, categorie, priorite, concerne],
        );
        const creee = reclamation(rows[0]);
        const h = await client.query(
          `INSERT INTO reclamations_historique (reclamation_id, ancien_statut, nouveau_statut, auteur_id)
           VALUES ($1, NULL, 'OUVERTE', $2) RETURNING id`,
          [creee.id, auteurId],
        );
        return { ...creee, evenementId: Number(h.rows[0].id) };
      });
    },

    async listerParAuteur(auteurId, page) {
      const { rows } = await pool.query(
        `SELECT ${champs} FROM reclamations WHERE auteur_id = $1
         ORDER BY cree_le DESC, id DESC LIMIT ${TAILLE_PAGE} OFFSET $2`,
        [auteurId, page * TAILLE_PAGE],
      );
      return rows.map(reclamation);
    },

    async lister({ statut, page }) {
      const { rows } = await pool.query(
        `SELECT ${champs} FROM reclamations WHERE ($1::text IS NULL OR statut = $1)
         ORDER BY cree_le DESC, id DESC LIMIT ${TAILLE_PAGE} OFFSET $2`,
        [statut ?? null, page * TAILLE_PAGE],
      );
      return rows.map(reclamation);
    },

    async trouver(id) {
      const { rows } = await pool.query(`SELECT ${champs} FROM reclamations WHERE id = $1`, [id]);
      if (!rows.length) return null;
      const h = await pool.query(
        `SELECT ancien_statut AS "ancienStatut", nouveau_statut AS "nouveauStatut", commentaire,
                auteur_id AS "auteurId", cree_le AS "creeLe"
         FROM reclamations_historique WHERE reclamation_id = $1 ORDER BY cree_le, id`,
        [id],
      );
      const p = await pool.query(
        'SELECT id, nom, type, taille FROM reclamations_pieces WHERE reclamation_id = $1 ORDER BY id', [id],
      );
      return { ...reclamation(rows[0]), historique: h.rows.map((l) => ({ ...l, auteurId: Number(l.auteurId) })),
        pieces: p.rows.map((l) => ({ ...l, id: Number(l.id) })) };
    },

    /** Modification par l'auteur, tant que l'administrateur n'a pas pris la réclamation en charge. */
    async modifier(id, { sujet, description, categorie, priorite, concerne }) {
      const { rows } = await pool.query(
        `UPDATE reclamations SET sujet = $2, description = $3, categorie = $4, priorite = $5, concerne = $6,
                maj_le = CURRENT_TIMESTAMP
         WHERE id = $1 AND statut = 'OUVERTE' RETURNING ${champs}`,
        [id, sujet, description, categorie, priorite, concerne],
      );
      return rows.length ? reclamation(rows[0]) : null;
    },

    async annuler(id, auteurId) {
      return enTransaction(async (client) => {
        const { rows } = await client.query('SELECT statut FROM reclamations WHERE id = $1 FOR UPDATE', [id]);
        const ancien = rows[0]?.statut;
        if (!['OUVERTE', 'EN_COURS'].includes(ancien)) return null;
        const maj = await client.query(
          `UPDATE reclamations SET statut = 'ANNULEE', maj_le = CURRENT_TIMESTAMP WHERE id = $1 RETURNING ${champs}`,
          [id],
        );
        const h = await client.query(
          `INSERT INTO reclamations_historique (reclamation_id, ancien_statut, nouveau_statut, auteur_id)
           VALUES ($1, $2, 'ANNULEE', $3) RETURNING id`,
          [id, ancien, auteurId],
        );
        return { ...reclamation(maj.rows[0]), evenementId: Number(h.rows[0].id) };
      });
    },

    /** `null` si la réclamation porte déjà le nombre maximal de pièces. */
    async ajouterPiece(id, { nom, type, contenu }) {
      return enTransaction(async (client) => {
        await client.query('SELECT 1 FROM reclamations WHERE id = $1 FOR UPDATE', [id]);
        const n = await client.query('SELECT COUNT(*) AS n FROM reclamations_pieces WHERE reclamation_id = $1', [id]);
        if (Number(n.rows[0].n) >= MAX_PIECES) return null;
        const { rows } = await client.query(
          `INSERT INTO reclamations_pieces (reclamation_id, nom, type, taille, contenu)
           VALUES ($1, $2, $3, $4, $5) RETURNING id, nom, type, taille`,
          [id, nom, type, contenu.length, contenu],
        );
        return { ...rows[0], id: Number(rows[0].id) };
      });
    },

    async trouverPiece(id, pieceId) {
      const { rows } = await pool.query(
        'SELECT nom, type, contenu FROM reclamations_pieces WHERE reclamation_id = $1 AND id = $2', [id, pieceId],
      );
      return rows[0] ?? null;
    },

    async supprimerPiece(id, pieceId) {
      const { rowCount } = await pool.query(
        'DELETE FROM reclamations_pieces WHERE reclamation_id = $1 AND id = $2', [id, pieceId],
      );
      return rowCount > 0;
    },

    /**
     * Fait passer la réclamation de l'un des statuts `depuis` vers `vers`.
     * Résultat : { etat: 'introuvable' | 'conflit' | 'ok', reclamation }.
     */
    async changerStatut(id, { depuis, vers, reponse, adminId }) {
      return enTransaction(async (client) => {
        const { rows } = await client.query('SELECT statut FROM reclamations WHERE id = $1 FOR UPDATE', [id]);
        if (!rows.length) return { etat: 'introuvable' };
        const ancien = rows[0].statut;
        if (!depuis.includes(ancien)) return { etat: 'conflit', statut: ancien };
        const maj = await client.query(
          `UPDATE reclamations SET statut = $2, reponse = COALESCE($3, reponse), traitee_par = $4,
                  maj_le = CURRENT_TIMESTAMP
           WHERE id = $1 RETURNING ${champs}`,
          [id, vers, reponse ?? null, adminId],
        );
        const h = await client.query(
          `INSERT INTO reclamations_historique (reclamation_id, ancien_statut, nouveau_statut, commentaire, auteur_id)
           VALUES ($1, $2, $3, $4, $5) RETURNING id`,
          [id, ancien, vers, reponse ?? null, adminId],
        );
        return { etat: 'ok', reclamation: { ...reclamation(maj.rows[0]), evenementId: Number(h.rows[0].id) } };
      });
    },
  };
}
