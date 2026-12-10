package com.guideme.ms6posts.messaging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

/**
 * Lit périodiquement la table commentaire_event_outbox dans l'ordre d'insertion,
 * envoie chaque événement à Kafka et ne supprime la ligne qu'après confirmation du broker.
 */
@Component
public class CommentaireEventProducer {

    private static final Logger log = LoggerFactory.getLogger(CommentaireEventProducer.class);
    private static final long DELAI_CONFIRMATION_SECONDES = 5L;

    private final EvenementOutboxRepository outbox;
    private final ObjectProvider<KafkaTemplate<String, Object>> kafkaProvider;
    private final JsonMapper mapper;
    private final String topic;
    private final boolean enabled;

    public CommentaireEventProducer(
            EvenementOutboxRepository outbox,
            ObjectProvider<KafkaTemplate<String, Object>> kafkaProvider,
            JsonMapper mapper,
            @Value("${ms6.kafka.topic.commentaires:ms6.commentaire.events}") String topic,
            @Value("${ms6.kafka.enabled:true}") boolean enabled) {
        this.outbox = outbox;
        this.kafkaProvider = kafkaProvider;
        this.mapper = mapper;
        this.topic = topic;
        this.enabled = enabled;
    }

    @Scheduled(fixedDelayString = "${ms6.kafka.publication.interval-ms:5000}")
    void publierEnAttente() {
        envoyerEvenementsEnAttente();
    }

    /** Retourne le nombre d'événements envoyés et supprimés de l'outbox. */
    int envoyerEvenementsEnAttente() {
        if (!enabled) {
            return 0;
        }
        KafkaTemplate<String, Object> kafka = kafkaProvider.getIfAvailable();
        if (kafka == null) {
            return 0;
        }

        int envoyes = 0;
        for (EvenementOutbox ligne : outbox.findTop50ByOrderByIdAsc()) {
            CommentaireEvent evenement;
            try {
                evenement = mapper.readValue(ligne.getPayload(), CommentaireEvent.class);
            } catch (JacksonException ex) {
                log.error("Événement outbox illisible, supprimé : id={} cause={}", ligne.getId(), ex.getMessage());
                outbox.deleteById(ligne.getId());
                continue;
            }

            try {
                SendResult<String, Object> resultat = kafka.send(topic, ligne.getCle(), evenement)
                        .get(DELAI_CONFIRMATION_SECONDES, TimeUnit.SECONDS);
                outbox.deleteById(ligne.getId());
                envoyes++;
                log.info("Événement Kafka publié : eventId={} topic={} partition={} offset={}",
                        evenement.eventId(),
                        topic,
                        resultat.getRecordMetadata().partition(),
                        resultat.getRecordMetadata().offset());
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                return envoyes;
            } catch (ExecutionException | TimeoutException | RuntimeException ex) {
                log.warn("Envoi Kafka échoué, nouvel essai au prochain passage : eventId={} cause={}",
                        evenement.eventId(), ex.getMessage());
                return envoyes;
            }
        }
        return envoyes;
    }
}
