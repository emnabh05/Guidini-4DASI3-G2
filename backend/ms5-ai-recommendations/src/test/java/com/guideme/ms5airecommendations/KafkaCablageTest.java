package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.messaging.CommentaireListener;
import com.guideme.ms5airecommendations.messaging.EmetteurNotifications;
import com.guideme.ms5airecommendations.messaging.ProduitPublieListener;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.ApplicationContext;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Avec Kafka active, l'application demarre meme sans broker et expose l'ecouteur et l'emetteur. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-kafka-test", "eureka.client.enabled=false",
        "spring.kafka.listener.auto-startup=false", "spring.kafka.admin.properties.default.api.timeout.ms=1000", "spring.kafka.admin.properties.request.timeout.ms=1000", "spring.kafka.properties.max.block.ms=1000"})
class KafkaCablageTest {

    @Autowired ApplicationContext contexte;

    @Test
    void ecouteur_et_emetteur_sont_presents() {
        assertEquals(1, contexte.getBeansOfType(CommentaireListener.class).size());
        assertEquals(1, contexte.getBeansOfType(ProduitPublieListener.class).size());
        assertEquals(2, contexte.getBeansOfType(EmetteurNotifications.class).size()); // Kafka + flux SSE
    }
}
