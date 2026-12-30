import { Kafka } from 'kafkajs';

const titres = {
  CANDIDATURE_SENT: 'Nouvelle candidature spontanée',
  CANDIDATURE_REFUSED: 'Candidature refusée',
  CANDIDATURE_EXPIRED: 'Candidature expirée',
  CANDIDATURE_EXPIRING_SOON: 'Réponse à la candidature attendue bientôt',
  PRICE_PROPOSED: 'Nouvelle proposition tarifaire',
  PRICE_ACCEPTED: 'Tarif accepté par le prestataire',
  PRICE_REFUSED: 'Proposition refusée par le prestataire',
  CANDIDATURE_WITHDRAWN: 'Candidature retirée',
  INVITATION_EXPIRING_SOON: 'Le délai de réponse expire bientôt',
  INVITATION_EXPIRED: 'Invitation expirée',
  INVITATION_SENT: 'Nouvelle invitation',
  INVITATION_ACCEPTED: 'Invitation acceptée',
  INVITATION_REFUSED: 'Invitation refusée',
  PLANNING_CONFLICT: 'Recrutement interrompu pour indisponibilité',
  MISSION_CONFIRMED: 'Mission confirmée après accord sur le tarif',
  MISSION_REMINDER: 'Votre mission commence dans les prochaines 24 heures',
  PROFESSIONAL_SELECTED: 'Vous avez été retenu',
  PROFESSIONAL_NOT_SELECTED: 'Votre candidature n’a pas été retenue',
  MISSION_UPDATED: 'Mission modifiée',
  MISSION_CANCELLED: 'Mission annulée',
  MISSION_STATUS_CHANGED: 'Statut de la mission mis à jour',
};
const idValide = (id) => Number.isSafeInteger(id) && id > 0;

async function traiterEvenementMs3(evenement, notifications, flux) {
  const montant = Number(evenement.montantTotal);
  if (!idValide(evenement.idReservation) || !idValide(evenement.idClient)
    || !idValide(evenement.nombrePlaces) || !Number.isFinite(montant) || montant < 0
    || typeof evenement.dateConfirmation !== 'string'
    || !Number.isFinite(Date.parse(evenement.dateConfirmation))) {
    console.warn('Message Kafka ignoré : événement de réservation MS3 invalide.');
    return;
  }

  const id = evenement.idReservation;
  const destinataire = evenement.idClient;
  const annulation = evenement.eventType === 'RESERVATION_CANCELLED';
  if (evenement.eventType && !annulation
    && !['RESERVATION_CONFIRMED', 'RESERVATION_CONFIRME'].includes(evenement.eventType)) {
    console.warn('Evenement MS3 ignore : type inconnu.');
    return;
  }
  const date = new Date(evenement.dateConfirmation).toLocaleString('fr-TN', { dateStyle: 'long', timeStyle: 'short' });
  const reference = `réservation n°${id}`;
  const montantFormate = montant.toLocaleString('fr-TN', { maximumFractionDigits: 2 });
  const detailPaiement = evenement.statutPaiement === 'EN_ATTENTE'
    ? 'Le règlement est à effectuer sur place.'
    : 'Le paiement est validé.';
  const aCreer = annulation
    ? [{ suffixe: 'annulation', type: 'RESERVATION_CANCELLED', titre: 'Réservation annulée',
        message: `La ${reference} a été annulée le ${date}. ${evenement.nombrePlaces} place(s) ont été libérées. Montant de la réservation : ${montantFormate} TND.${evenement.motifAnnulation ? ` Motif : ${evenement.motifAnnulation}` : ' Aucun motif particulier n’a été renseigné.'}` }]
    : [{ suffixe: 'reservation', type: 'RESERVATION_CONFIRMED', titre: 'Réservation confirmée',
        message: `Votre ${reference} a été confirmée le ${date}. ${evenement.nombrePlaces} place(s) réservée(s), pour un montant total de ${montantFormate} TND. ${detailPaiement}` }];
  const remboursementEffectue = evenement.remboursementEffectue === true
    || evenement.statutPaiement === 'REMBOURSE';
  if (annulation && remboursementEffectue) {
    aCreer.push({ suffixe: 'remboursement', type: 'PAYMENT_REFUNDED', titre: 'Paiement remboursé',
      message: `Le remboursement simulé de ${montantFormate} TND pour la ${reference} a été enregistré le ${date}. Aucun virement bancaire réel n’est déclenché.` });
  }
  if (!annulation && (!evenement.statutPaiement || evenement.statutPaiement === 'VALIDE')) {
    aCreer.push({ suffixe: 'paiement', type: 'PAYMENT_CONFIRMED', titre: 'Paiement confirmé',
      message: `Votre paiement de ${montantFormate} TND a été validé le ${date} pour la ${reference}. La réservation est confirmée et les places sont bloquées.` });
  }
  for (const item of aCreer) {
    const creee = await notifications.enregistrer({
      id: `ms3:${id}:${item.suffixe}`, type: item.type, titre: item.titre, message: item.message,
      missionId: null, invitationId: null, destinataire, creeLe: evenement.dateConfirmation,
      resourceType: 'RESERVATION', resourceId: id,
    });
    if (creee) flux?.publier(destinataire, 'notification', creee);
  }
  console.info(`Événement MS3 traité : réservation ${id}, notifications envoyées au client ${destinataire}.`);
}

// Événements de MS2 (produits et offres touristiques) : titre et message de chaque notification.
const modelesMs2 = {
  PRODUCT_SUBMITTED: { titre: 'Nouvelle demande de validation',
    message: (t) => `Le prestataire a soumis le produit touristique « ${t} » pour validation.` },
  PRODUCT_PUBLISHED: { titre: 'Produit publié avec succès',
    message: (t) => `Votre produit touristique « ${t} » a été validé et publié.` },
  PRODUCT_REFUSED: { titre: 'Produit refusé',
    message: (t) => `Votre produit touristique « ${t} » a été refusé par l’administrateur.` },
  OFFER_SUBMITTED: { titre: 'Nouvelle offre en attente de validation',
    message: (t) => `Le prestataire a soumis l’offre touristique « ${t} » pour validation.` },
  OFFER_PUBLISHED: { titre: 'Offre publiée avec succès',
    message: (t) => `Votre offre touristique « ${t} » a été validée et publiée.` },
  OFFER_REFUSED: { titre: 'Offre touristique refusée',
    message: (t) => `Votre offre touristique « ${t} » a été refusée par l’administrateur.` },
};
const ressourcesMs2 = { PRODUCT: 'Produit', OFFER: 'Offre' };

async function traiterEvenementMs2(evenement, notifications, flux, administrateurs) {
  const parRole = evenement.recipientId == null && evenement.recipientRole === 'ADMIN';
  if (evenement.schemaVersion !== 1 || typeof evenement.eventId !== 'string' || !/^[\w:-]{1,60}$/.test(evenement.eventId)
    || !Object.hasOwn(modelesMs2, evenement.eventType)
    || !Object.hasOwn(ressourcesMs2, evenement.resourceType)
    || !evenement.eventType.startsWith(evenement.resourceType)
    || !idValide(evenement.resourceId)
    || !(parRole || idValide(evenement.recipientId))
    || typeof evenement.timestamp !== 'string' || !Number.isFinite(Date.parse(evenement.timestamp))) {
    console.warn('Message Kafka ignoré : événement de MS2 invalide.');
    return;
  }

  const modele = modelesMs2[evenement.eventType];
  const titre = evenement.resourceTitle || `${ressourcesMs2[evenement.resourceType]} n°${evenement.resourceId}`;
  let message = modele.message(titre);
  if (evenement.refusalReason && evenement.eventType.endsWith('_REFUSED')) message += ` Motif : ${evenement.refusalReason}`;

  // Un destinataire précis, ou une notification individuelle par administrateur configuré.
  const destinataires = parRole ? await administrateurs.lister() : [evenement.recipientId];
  if (!destinataires.length) console.warn('Aucun administrateur configuré (MS7_ADMIN_IDS) : notification de MS2 non distribuée.');
  for (const destinataire of destinataires) {
    const creee = await notifications.enregistrer({
      id: parRole ? `${evenement.eventId}:${destinataire}` : evenement.eventId,
      type: evenement.eventType, titre: modele.titre, message,
      missionId: null, invitationId: null, destinataire, creeLe: evenement.timestamp,
      resourceType: evenement.resourceType, resourceId: evenement.resourceId,
    });
    if (creee) flux?.publier(destinataire, 'notification', creee);
    // Trace visible dans la console : notification creee, ou doublon ignore (meme eventId deja recu).
    console.log(creee
      ? `Notification MS2 recue : ${evenement.eventType} « ${titre} » -> utilisateur ${destinataire}`
      : `Evenement MS2 deja traite (doublon ignore) : ${evenement.eventType} « ${titre} » -> utilisateur ${destinataire}`);
  }
}

// Événements de MS1 (inscriptions et documents des professionnels) : une notification par administrateur.
const modelesMs1 = {
  USER_REGISTERED: { titre: 'Nouvelle inscription à valider',
    message: (t) => `${t} vient de créer un compte professionnel et attend votre validation.` },
  DOCUMENT_SUBMITTED: { titre: 'Nouveau document à valider',
    message: (t) => `${t} a déposé un document justificatif à vérifier.` },
};
const ressourcesMs1 = { USER: 'Utilisateur', DOCUMENT: 'Document' };

async function traiterEvenementMs1(evenement, notifications, flux, administrateurs) {
  if (evenement.schemaVersion !== 1 || typeof evenement.eventId !== 'string' || !/^[\w:-]{1,60}$/.test(evenement.eventId)
    || !Object.hasOwn(modelesMs1, evenement.eventType)
    || !Object.hasOwn(ressourcesMs1, evenement.resourceType)
    || !evenement.eventType.startsWith(evenement.resourceType)
    || !idValide(evenement.resourceId)
    || evenement.recipientRole !== 'ADMIN'
    || typeof evenement.timestamp !== 'string' || !Number.isFinite(Date.parse(evenement.timestamp))) {
    console.warn('Message Kafka ignoré : événement de MS1 invalide.');
    return;
  }
  const modele = modelesMs1[evenement.eventType];
  const titre = evenement.resourceTitle || `${ressourcesMs1[evenement.resourceType]} n°${evenement.resourceId}`;
  const destinataires = await administrateurs.lister();
  if (!destinataires.length) console.warn('Aucun administrateur configuré (MS7_ADMIN_IDS) : notification de MS1 non distribuée.');
  for (const destinataire of destinataires) {
    const creee = await notifications.enregistrer({
      id: `${evenement.eventId}:${destinataire}`,
      type: evenement.eventType, titre: modele.titre, message: modele.message(titre),
      missionId: null, invitationId: null, destinataire, creeLe: evenement.timestamp,
      resourceType: evenement.resourceType, resourceId: evenement.resourceId,
    });
    if (creee) flux?.publier(destinataire, 'notification', creee);
    console.log(creee
      ? `Notification MS1 recue : ${evenement.eventType} « ${titre} » -> admin ${destinataire}`
      : `Evenement MS1 deja traite (doublon ignore) : ${evenement.eventType} -> admin ${destinataire}`);
  }
}

async function traiterEvenementMs6(evenement, notifications, flux) {
  if (evenement.schemaVersion !== 1 || evenement.eventType !== 'COMMENT_ADDED'
    || typeof evenement.eventId !== 'string' || !/^[\w:-]{1,80}$/.test(evenement.eventId)
    || !idValide(evenement.postId) || !idValide(evenement.recipientId)
    || typeof evenement.timestamp !== 'string' || !Number.isFinite(Date.parse(evenement.timestamp))) {
    console.warn('Message Kafka ignoré : événement de commentaire MS6 invalide.');
    return;
  }

  const auteur = typeof evenement.auteurCommentaireNom === 'string' && evenement.auteurCommentaireNom.trim()
    ? evenement.auteurCommentaireNom.trim()
    : 'Un utilisateur';
  const titre = typeof evenement.postTitle === 'string' && evenement.postTitle.trim()
    ? evenement.postTitle.trim()
    : `Publication n°${evenement.postId}`;

  const creee = await notifications.enregistrer({
    id: evenement.eventId,
    type: 'COMMENT_ADDED',
    titre: 'Nouveau commentaire',
    message: `${auteur} a commenté votre publication « ${titre} ».`,
    missionId: null,
    invitationId: null,
    destinataire: evenement.recipientId,
    creeLe: evenement.timestamp,
    resourceType: 'POST',
    resourceId: evenement.postId,
  });
  if (creee) flux?.publier(evenement.recipientId, 'notification', creee);
  console.info(`Événement MS6 traité : commentaire sur la publication ${evenement.postId}, notification envoyée à l’utilisateur ${evenement.recipientId}.`);
}

export async function traiterMessage(value, notifications, flux, administrateurs) {
  let evenement;
  try {
    evenement = JSON.parse(value?.toString('utf8') ?? '');
  } catch {
    console.warn('Message Kafka ignoré : JSON invalide.');
    return;
  }
  if (evenement?.source === 'MS1') return traiterEvenementMs1(evenement, notifications, flux, administrateurs);
  if (evenement?.source === 'MS6') return traiterEvenementMs6(evenement, notifications, flux);
  if (evenement?.source === 'MS2') return traiterEvenementMs2(evenement, notifications, flux, administrateurs);
  if (evenement?.source === 'MS3'
    || (evenement && Object.hasOwn(evenement, 'idReservation') && Object.hasOwn(evenement, 'idClient'))) {
    return traiterEvenementMs3(evenement, notifications, flux);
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
  if (['INVITATION_ACCEPTED', 'PRICE_ACCEPTED', 'PRICE_PROPOSED', 'INVITATION_SENT', 'CANDIDATURE_SENT'].includes(evenement.eventType) && Number.isFinite(evenement.proposedPrice)) {
    details.push(`Tarif : ${evenement.proposedPrice} DT / jour`);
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

export function creerConsommateur(env, notifications, flux, administrateurs) {
  const kafka = new Kafka({
    clientId: env.KAFKA_CLIENT_ID || 'ms7-notifications',
    brokers: (env.KAFKA_BROKERS || 'localhost:9092').split(',').map((broker) => broker.trim()).filter(Boolean),
  });
  const consumer = kafka.consumer({ groupId: env.KAFKA_GROUP_ID || 'ms7-notifications' });
  return {
    async demarrer() {
      await consumer.connect();
      const topics = [env.KAFKA_MISSION_TOPIC || 'ms4.mission.events', env.KAFKA_LEGACY_TOPIC ?? 'ms4.invitation.creee',
        env.KAFKA_MS2_TOPIC || 'ms2.product.events', env.KAFKA_MS3_TOPIC || 'reservation.confirmee',
        env.KAFKA_MS6_TOPIC || 'ms6.commentaire.events', env.KAFKA_MS1_TOPIC || 'ms1.user.events'];
      await consumer.subscribe({ topics: [...new Set(topics.filter(Boolean))], fromBeginning: true });
      await consumer.run({ eachMessage: ({ message }) => traiterMessage(message.value, notifications, flux, administrateurs) });
    },
    arreter: () => consumer.disconnect(),
    surArretInattendu(callback) {
      consumer.on(consumer.events.CRASH, ({ payload }) => {
        if (!payload.restart) callback(payload.error);
      });
    },
  };
}