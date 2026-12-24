const champs = `event_id AS "id", invitation_id AS "invitationId", mission_id AS "missionId",
                type, titre, message, cree_le AS "creeLe", lue_le AS "lueLe",
                resource_type AS "resourceType", resource_id AS "resourceId"`;

function notification(row) {
  let message = row.message;
  if (row.type === 'RESERVATION_CONFIRMED') {
    const details = message?.match(/·\s*(.+?)(?:\s+est confirm[ée]e)?\.?$/i)?.[1];
    message = details ? `Réservation confirmée · ${details}.` : 'Votre réservation est confirmée.';
  } else if (row.type === 'PAYMENT_CONFIRMED') {
    const montant = message?.match(/([\d.,]+\s*TND)/i)?.[1];
    message = montant ? `Paiement confirmé · ${montant}.` : 'Votre paiement est confirmé.';
  }
  return {
    ...row,
    message,
    invitationId: row.invitationId === null ? null : Number(row.invitationId),
    missionId: row.missionId === null ? null : Number(row.missionId),
    resourceId: row.resourceId == null ? null : Number(row.resourceId),
  };
}

export function creerDepotNotifications(pool) {
  return {
    async enregistrer(evenement) {
      const { rows } = await pool.query(
        `INSERT INTO notifications_invitation
         (event_id, invitation_id, mission_id, professionnel_id, cree_le, type, titre, message,
          resource_type, resource_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) ON CONFLICT (event_id) DO NOTHING
         RETURNING ${champs}`,
        [evenement.id, evenement.invitationId, evenement.missionId, evenement.destinataire,
          evenement.creeLe, evenement.type, evenement.titre, evenement.message,
          evenement.resourceType ?? null, evenement.resourceId ?? null],
      );
      return rows.length ? notification(rows[0]) : null;
    },
    async lister(destinataire, page) {
      const { rows } = await pool.query(
        `SELECT ${champs} FROM notifications_invitation WHERE professionnel_id = $1
         ORDER BY cree_le DESC, event_id DESC LIMIT 50 OFFSET $2`,
        [destinataire, page * 50],
      );
      return rows.map(notification);
    },
    async nonLues(destinataire) {
      const { rows } = await pool.query(
        'SELECT count(*) AS total FROM notifications_invitation WHERE professionnel_id = $1 AND lue_le IS NULL',
        [destinataire],
      );
      return Number(rows[0].total);
    },
    async marquerLue(id, destinataire, parInvitation = false) {
      const critere = parInvitation ? "invitation_id = $1 AND type = 'INVITATION_SENT'" : 'event_id = $1';
      const { rowCount } = await pool.query(
        `UPDATE notifications_invitation SET lue_le = COALESCE(lue_le, CURRENT_TIMESTAMP)
         WHERE ${critere} AND professionnel_id = $2`,
        [id, destinataire],
      );
      return rowCount > 0;
    },
    async toutSupprimer(destinataire) {
      const { rowCount } = await pool.query('DELETE FROM notifications_invitation WHERE professionnel_id = $1', [destinataire]);
      return rowCount;
    },
    async toutMarquerLu(destinataire) {
      await pool.query(
        'UPDATE notifications_invitation SET lue_le = CURRENT_TIMESTAMP WHERE professionnel_id = $1 AND lue_le IS NULL',
        [destinataire],
      );
    },
  };
}
