package com.guideme.ms5airecommendations.messaging;

import com.guideme.ms5airecommendations.service.CommentaireService;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.kafka.annotation.KafkaListener;
import org.springframework.stereotype.Component;

/** Ecoute les commentaires de MS6 : ils font evoluer les interets de leur auteur. */
@Component
@ConditionalOnProperty(name = "ms5.kafka.enabled", matchIfMissing = true)
public class CommentaireListener {

    private final CommentaireService service;

    public CommentaireListener(CommentaireService service) {
        this.service = service;
    }

    @KafkaListener(topics = "${ms5.kafka.topic.commentaires-ms6}", properties =
            "spring.json.value.default.type=com.guideme.ms5airecommendations.messaging.EvenementCommentaire")
    void surCommentaire(EvenementCommentaire evenement) {
        service.traiter(evenement);
    }
}
