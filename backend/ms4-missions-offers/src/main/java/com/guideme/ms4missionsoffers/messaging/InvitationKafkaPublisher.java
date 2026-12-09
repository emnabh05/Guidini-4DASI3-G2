package com.guideme.ms4missionsoffers.messaging;

import org.apache.kafka.clients.admin.NewTopic;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;

import java.util.concurrent.ExecutionException;

@Configuration(proxyBeanMethods = false)
@EnableScheduling
@ConditionalOnProperty(name = "ms4.kafka.publication.enabled", matchIfMissing = true)
public class InvitationKafkaPublisher {
    private static final Logger log = LoggerFactory.getLogger(InvitationKafkaPublisher.class);

    private final InvitationOutboxRepository outbox;
    private final KafkaTemplate<String, InvitationOutboxEvent.InvitationCreee> kafka;
    private final String topic;

    public InvitationKafkaPublisher(InvitationOutboxRepository outbox,
                                    KafkaTemplate<String, InvitationOutboxEvent.InvitationCreee> kafka,
                                    @Value("${ms4.kafka.topic.invitation-creee}") String topic) {
        this.outbox = outbox;
        this.kafka = kafka;
        this.topic = topic;
    }

    @Bean
    NewTopic invitationCreeeTopic() {
        return TopicBuilder.name(topic).build();
    }

    @Scheduled(fixedDelayString = "${ms4.kafka.publication.interval-ms:5000}")
    void publierInvitations() {
        for (InvitationOutboxEvent evenement : outbox.findTop20ByOrderByInvitationIdAsc()) {
            Long id = evenement.getInvitationId();
            try {
                kafka.send(topic, id.toString(), evenement.versMessage()).get();
            } catch (InterruptedException erreur) {
                Thread.currentThread().interrupt();
                return;
            } catch (ExecutionException | RuntimeException erreur) {
                log.warn("Publication Kafka différée pour l’invitation {} : {}", id, erreur.getMessage());
                return;
            }
            outbox.deleteById(id);
        }
    }
}
