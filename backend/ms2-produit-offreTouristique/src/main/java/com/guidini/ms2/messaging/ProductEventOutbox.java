package com.guidini.ms2.messaging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Ecrit chaque evenement metier dans la table outbox, dans la transaction de l'operation :
 * si l'operation est annulee, l'evenement l'est aussi ; si elle est validee, l'evenement est garanti
 * d'etre envoye (meme si Kafka est indisponible a cet instant).
 */
@Component
public class ProductEventOutbox {

    private static final Logger log = LoggerFactory.getLogger(ProductEventOutbox.class);

    private final EvenementOutboxRepository repository;
    private final JsonMapper mapper;

    public ProductEventOutbox(EvenementOutboxRepository repository, JsonMapper mapper) {
        this.repository = repository;
        this.mapper = mapper;
    }

    @EventListener
    public void enregistrer(ProductEvent evenement) {
        repository.save(new EvenementOutbox(evenement.eventId(), evenement.cleKafka(),
                mapper.writeValueAsString(evenement)));
        log.debug("Evenement ajoute a l'outbox : eventId={} eventType={} resourceId={}",
                evenement.eventId(), evenement.eventType(), evenement.resourceId());
    }
}
