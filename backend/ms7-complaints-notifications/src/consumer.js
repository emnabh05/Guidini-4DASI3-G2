import { Kafka } from 'kafkajs';

const titres = {
  INVITATION_SENT: 'Nouvelle invitation',
  INVITATION_ACCEPTED: 'Invitation acceptée',
  INVITATION_REFUSED: 'Invitation refusée',
  PROFESSIONAL_SELECTED: 'Vous avez été retenu',
  PROFESSIONAL_NOT_SELECTED: 'Votre candidature n’a pas été retenue',
  MISSION_UPDATED: 'Mission modifiée',
  MISSION_CANCELLED: 'Mission annulée',
  MISSION_STATUS_CHANGED: 'Statut de la mission mis à jour',
};
const idValide = (id) => Number.isSafeInteger(id) && id > 0;

export async function traiterMessage(value, notifications, flux) {
  let evenement;
  try {
    evenement = JSON.parse(value?.toString('utf8') ?? '');
  } catch {
    console.warn('Message Kafka ignoré : JSON invalide.');
    return;
  }

  if (evenement && !Object.hasOwn(evenement, 'eventId') && idValide(evenement.invitationId)) {
    evenement = {
      ...evenement, eventId: `invitation:${evenement.invitationId}`, eventType: 'INVITATION_SENT',
      schemaVersion: 1, source: 'MS4', recipientId: evenement.professionnelId, timestamp: evenement.creeLe,
    };
  }
  if (!evenement || evenement.schemaVersion !== 1 || evenement.source !== 'MS4'
    || typeof evenement.eventId !== 'string' || !/^[\w:-]{1,80}$/.test(evenement.eventId)
    || !Object.hasOwn(titres, evenement.eventType)
    || !idValide(evenement.missionId) || !idValide(evenement.recipientId)
    || (evenement.invitationId != null && !idValide(evenement.invitationId))
    || typeof evenement.timestamp !== 'string' || !Number.isFinite(Date.parse(evenement.timestamp))) {
    console.warn('Message Kafka ignoré : événement d’invitation invalide.');
    return;
  }

  const mission = evenement.missionTitle || `Mission n°${evenement.missionId}`;
  const details = [mission];
  if (evenement.eventType === 'INVITATION_ACCEPTED' && Number.isFinite(evenement.proposedPrice)) {
    details.push(`Tarif proposé : ${evenement.proposedPrice}`);
  }
  if (evenement.eventType === 'MISSION_STATUS_CHANGED' && evenement.missionStatus) {
    details.push(`Statut : ${evenement.missionStatus}`);
  }
  const creee = await notifications.enregistrer({
    id: evenement.eventId, type: evenement.eventType, titre: titres[evenement.eventType],
    message: details.join(' · '), missionId: evenement.missionId,
    invitationId: evenement.invitationId ?? null, destinataire: evenement.recipientId, creeLe: evenement.timestamp,
  });
  if (creee) flux?.publier(evenement.recipientId, 'notification', creee);
}

export function creerConsommateur(env, notifications, flux) {
  const kafka = new Kafka({
    clientId: env.KAFKA_CLIENT_ID || 'ms7-notifications',
    brokers: (env.KAFKA_BROKERS || 'localhost:9092').split(',').map((broker) => broker.trim()).filter(Boolean),
  });
  const consumer = kafka.consumer({ groupId: env.KAFKA_GROUP_ID || 'ms7-notifications' });
  return {
    async demarrer() {
      await consumer.connect();
      const topics = [env.KAFKA_MISSION_TOPIC || 'ms4.mission.events', env.KAFKA_LEGACY_TOPIC ?? 'ms4.invitation.creee'];
      await consumer.subscribe({ topics: [...new Set(topics.filter(Boolean))], fromBeginning: true });
      await consumer.run({ eachMessage: ({ message }) => traiterMessage(message.value, notifications, flux) });
    },
    arreter: () => consumer.disconnect(),
    surArretInattendu(callback) {
      consumer.on(consumer.events.CRASH, ({ payload }) => {
        if (!payload.restart) callback(payload.error);
      });
    },
  };
}
