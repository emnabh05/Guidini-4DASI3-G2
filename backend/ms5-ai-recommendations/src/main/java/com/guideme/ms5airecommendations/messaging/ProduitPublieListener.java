package com.guideme.ms5airecommendations.messaging;

import com.guideme.ms5airecommendations.service.NotificationOffreService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** Ecoute les produits publies par MS2 et declenche les notifications. */
@Component
@ConditionalOnProperty(name = "ms5.kafka.enabled", matchIfMissing = true)
public class ProduitPublieListener {

    private final NotificationOffreService service;

    public ProduitPublieListener(NotificationOffreService service) {
        this.service = service;
    }

    @KafkaListener(topics = "${ms5.kafka.topic.produit-publie}")
    void surProduitPublie(ProduitPublieEvent evenement) {
        service.notifier(evenement);
    }
}
