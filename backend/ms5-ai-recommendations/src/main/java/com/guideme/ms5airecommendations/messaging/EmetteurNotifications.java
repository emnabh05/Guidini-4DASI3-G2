package com.guideme.ms5airecommendations.messaging;

/** Point de sortie des notifications : Kafka en fonctionnement normal, absent quand ms5.kafka.enabled=false. */
public interface EmetteurNotifications {

    void emettre(NotificationOffreEvent notification);
}
