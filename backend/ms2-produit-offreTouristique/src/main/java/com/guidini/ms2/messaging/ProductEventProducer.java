package com.guidini.ms2.messaging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.kafka.support.SendResult;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;
import java.util.concurrent.ExecutionException;

/**
 * Envoie a Kafka les evenements de l'outbox, du plus ancien au plus recent, et ne supprime une ligne
 * qu'apres confirmation de Kafka. Si Kafka est indisponible, l'envoi s'arrete et reprend au passage
 * suivant : aucun evenement n'est perdu et l'API metier n'est jamais ralentie.
 * Livraison "au moins une fois" : un doublon est possible (envoi reussi puis suppression echouee),
 * MS7 deduplique avec eventId.
 */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
@ConditionalOnProperty(name = "ms2.kafka.publication.enabled", matchIfMissing = true)
public class ProductEventProducer {

    private static final Logger log = LoggerFactory.getLogger(ProductEventProducer.class);

    private final EvenementOutboxRepository outbox;
    private final KafkaTemplate<String, Object> kafka;
    private final JsonMapper mapper;
    private final String topic;

    public ProductEventProducer(EvenementOutboxRepository outbox, KafkaTemplate<String, Object> kafka,
            JsonMapper mapper, @Value("${app.kafka.topics.product-events}") String topic) {
        this.outbox = outbox;
        this.kafka = kafka;
        this.mapper = mapper;
        this.topic = topic;
    }

    @Scheduled(fixedDelayString = "${ms2.kafka.publication.interval-ms:5000}")
    void publierEnAttente() {
        envoyerEvenementsEnAttente();
    }

    /** Retourne le nombre d'evenements envoyes et supprimes de l'outbox. */
    int envoyerEvenementsEnAttente() {
        int envoyes = 0;
        for (EvenementOutbox ligne : outbox.findTop20ByOrderByIdAsc()) {
            ProductEvent evenement;
            try {
                evenement = mapper.readValue(ligne.getPayload(), ProductEvent.class);
            } catch (JacksonException erreur) {
                log.error("Evenement outbox illisible, ignore : eventId={} cause={}", ligne.getEventId(), erreur.toString());
                outbox.deleteById(ligne.getId());
                continue;
            }
            try {
                SendResult<String, Object> resultat = kafka.send(topic, ligne.getCle(), evenement).get();
                outbox.deleteById(ligne.getId());
                envoyes++;
                log.info("Evenement Kafka publie : eventId={} eventType={} resourceId={} partition={} offset={}",
                        evenement.eventId(), evenement.eventType(), evenement.resourceId(),
                        resultat.getRecordMetadata().partition(), resultat.getRecordMetadata().offset());
            } catch (InterruptedException erreur) {
                Thread.currentThread().interrupt();
                return envoyes;
            } catch (ExecutionException | RuntimeException erreur) {
                log.warn("Publication Kafka differee : eventId={} eventType={} resourceId={} cause={}",
                        evenement.eventId(), evenement.eventType(), evenement.resourceId(), erreur.getMessage());
                return envoyes;
            }
        }
        return envoyes;
    }
}
