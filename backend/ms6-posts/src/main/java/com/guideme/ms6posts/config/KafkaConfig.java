package com.guideme.ms6posts.config;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

@Configuration
@ConditionalOnProperty(name = "ms6.kafka.enabled", matchIfMissing = true)
public class KafkaConfig {

    @Bean
    NewTopic commentaireEventsTopic(
            @Value("${ms6.kafka.topic.commentaires:ms6.commentaire.events}") String topicName) {
        return TopicBuilder.name(topicName)
                .partitions(3)
                .replicas(1)
                .build();
    }
}
