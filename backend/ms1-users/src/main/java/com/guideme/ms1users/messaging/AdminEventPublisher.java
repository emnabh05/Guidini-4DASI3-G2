package com.guideme.ms1users.messaging;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Component;

/** Prévient les administrateurs (via Kafka, puis MS7) : une panne Kafka ne bloque jamais l'API. */
@Component
public class AdminEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(AdminEventPublisher.class);

    private final KafkaTemplate<String, Object> kafka;
    private final String topic;

    public AdminEventPublisher(KafkaTemplate<String, Object> kafka,
                               @Value("${app.kafka.topics.user-events}") String topic) {
        this.kafka = kafka;
        this.topic = topic;
    }

    public void inscriptionProfessionnel(Long idUtilisateur, String nomComplet, String role) {
        envoyer("USER_REGISTERED", "USER", idUtilisateur, nomComplet + " (" + role + ")");
    }

    public void documentDepose(Long idDocument, String nomComplet) {
        envoyer("DOCUMENT_SUBMITTED", "DOCUMENT", idDocument, nomComplet);
    }

    private void envoyer(String type, String ressource, Long id, String titre) {
        try {
            Map<String, Object> e = new LinkedHashMap<>();
            e.put("source", "MS1");
            e.put("schemaVersion", 1);
            e.put("eventId", UUID.randomUUID().toString());
            e.put("eventType", type);
            e.put("resourceType", ressource);
            e.put("resourceId", id);
            e.put("resourceTitle", titre);
            e.put("recipientId", null);
            e.put("recipientRole", "ADMIN");
            e.put("timestamp", Instant.now().toString());
            kafka.send(topic, ressource + ":" + id, e).whenComplete((r, ex) -> {
                if (ex != null) log.warn("Notification admin non envoyée ({}): {}", type, ex.getMessage());
            });
        } catch (Exception ex) {
            log.warn("Notification admin non envoyée ({}): {}", type, ex.getMessage());
        }
    }
}