package com.guideme.ms5airecommendations.messaging;

import com.guideme.ms5airecommendations.service.EvenementCatalogueService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** Ecoute les evenements du catalogue de MS2 et declenche les notifications. */
@Component
@ConditionalOnProperty(name = "ms5.kafka.enabled", matchIfMissing = true)
public class ProduitPublieListener {

    private final EvenementCatalogueService service;

    public ProduitPublieListener(EvenementCatalogueService service) {
        this.service = service;
    }

    @KafkaListener(topics = "${ms5.kafka.topic.evenements-ms2}")
    void surEvenement(EvenementMs2 evenement) {
        service.traiter(evenement);
    }
}
