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
    private final MissionOutboxRepository missions;
    private final KafkaTemplate<String, Object> kafka;
    private final String topic;
    private final String topicMissions;

    public InvitationKafkaPublisher(InvitationOutboxRepository outbox,
                                    MissionOutboxRepository missions, KafkaTemplate<String, Object> kafka,
                                    @Value("${ms4.kafka.topic.invitation-creee}") String topic,
                                    @Value("${ms4.kafka.topic.mission-events}") String topicMissions) {
        this.outbox = outbox;
        this.kafka = kafka;
        this.topic = topic;
        this.missions = missions;
        this.topicMissions = topicMissions;
    }

    @Bean
    NewTopic missionEventsTopic() {
        return TopicBuilder.name(topicMissions).build();
    }

    @Bean
    NewTopic invitationCreeeTopic() {
        return TopicBuilder.name(topic).build();
    }

    @Scheduled(fixedDelayString = "${ms4.kafka.publication.interval-ms:5000}")
    void publierInvitations() {
        for (InvitationOutboxEvent evenement : outbox.findTop20ByOrderByInvitationIdAsc()) {
            Long id = evenement.getInvitationId();
            if (!envoyer(topic, id.toString(), evenement.versMessage())) return;
            outbox.deleteById(id);
        }
        for (MissionOutboxEvent evenement : missions.findTop20ByOrderByIdAsc()) {
            MissionEvent message = evenement.message();
            if (!envoyer(topicMissions, message.missionId().toString(), message)) return;
            missions.deleteById(evenement.id());
        }
    }

    private boolean envoyer(String destination, String cle, Object message) {
        try {
            kafka.send(destination, cle, message).get();
            return true;
        } catch (InterruptedException erreur) {
            Thread.currentThread().interrupt();
        } catch (ExecutionException | RuntimeException erreur) {
            log.warn("Publication Kafka différée sur {} pour la clé {} : {}", destination, cle, erreur.getMessage());
        }
        return false;
    }
}
