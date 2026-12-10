package com.guidini.ms2.messaging;

import org.apache.kafka.clients.admin.NewTopic;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.kafka.config.TopicBuilder;

/** Declare le topic des evenements MS2 (cree au demarrage s'il n'existe pas deja). */
@Configuration(proxyBeanMethods = false)
public class KafkaTopicConfig {

    @Bean
    NewTopic productEventsTopic(@Value("${app.kafka.topics.product-events}") String topic) {
        return TopicBuilder.name(topic).build();
    }
}
