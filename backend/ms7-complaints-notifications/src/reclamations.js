export const STATUTS = ['OUVERTE', 'EN_COURS', 'RESOLUE', 'REJETEE'];
export const CATEGORIES = ['RESERVATION', 'PAIEMENT', 'PRODUIT', 'OFFRE', 'MISSION', 'COMPTE', 'AUTRE'];
export const TAILLE_PAGE = 20;

const champs = `id, auteur_id AS "auteurId", auteur_role AS "auteurRole", sujet, description, categorie, statut,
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
    async creer({ auteurId, auteurRole, sujet, description, categorie }) {
      return enTransaction(async (client) => {
        const { rows } = await client.query(
          `INSERT INTO reclamations (auteur_id, auteur_role, sujet, description, categorie)
           VALUES ($1, $2, $3, $4, $5) RETURNING ${champs}`,
          [auteurId, auteurRole, sujet, description, categorie],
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
      return { ...reclamation(rows[0]), historique: h.rows.map((l) => ({ ...l, auteurId: Number(l.auteurId) })) };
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
