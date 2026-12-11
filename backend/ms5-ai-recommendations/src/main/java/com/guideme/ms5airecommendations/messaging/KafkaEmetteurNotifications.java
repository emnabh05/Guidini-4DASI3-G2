package com.guideme.ms5airecommendations.messaging;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;
import org.springframework.kafka.core.KafkaTemplate;

/** Publie les notifications sur Kafka ; la cle est l'identifiant du touriste (ordre conserve par touriste). */
@Configuration(proxyBeanMethods = false)
@ConditionalOnProperty(name = "ms5.kafka.enabled", matchIfMissing = true)
public class KafkaEmetteurNotifications implements EmetteurNotifications {

    private final KafkaTemplate<String, NotificationOffreEvent> kafka;
    private final String topic;

    public KafkaEmetteurNotifications(KafkaTemplate<String, NotificationOffreEvent> kafka,
                                      @Value("${ms5.kafka.topic.notification-offre}") String topic) {
        this.kafka = kafka;
        this.topic = topic;
    }

    @Bean
    NewTopic notificationOffreTopic() {
        return TopicBuilder.name(topic).build();
    }

    @Override
    public void emettre(NotificationOffreEvent notification) {
        kafka.send(topic, String.valueOf(notification.idTouriste()), notification);
    }
}
