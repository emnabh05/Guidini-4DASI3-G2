package com.guideme.ms6posts.messaging;

import com.guideme.ms6posts.dto.AuteurInfo;
import com.guideme.ms6posts.entity.Commentaire;
import com.guideme.ms6posts.entity.Post;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.Objects;
import java.util.concurrent.CompletableFuture;

/** Publie les événements de commentaires sur Kafka de façon non bloquante si le broker est indisponible. */
@Service
public class CommentaireEventProducer {

    private static final Logger log = LoggerFactory.getLogger(CommentaireEventProducer.class);

    private final ObjectProvider<KafkaTemplate<String, Object>> kafkaProvider;
    private final String topic;
    private final boolean enabled;

    public CommentaireEventProducer(
            ObjectProvider<KafkaTemplate<String, Object>> kafkaProvider,
            @Value("${ms6.kafka.topic.commentaires:ms6.commentaire.events}") String topic,
            @Value("${ms6.kafka.enabled:true}") boolean enabled) {
        this.kafkaProvider = kafkaProvider;
        this.topic = topic;
        this.enabled = enabled;
    }

    public void publierNouveauCommentaire(Post post, Commentaire commentaire, AuteurInfo auteurCommentaire) {
        if (!enabled || post == null || commentaire == null
                || Objects.equals(post.getIdAuteur(), commentaire.getIdAuteur())) {
            return;
        }
        KafkaTemplate<String, Object> kafka = kafkaProvider.getIfAvailable();
        if (kafka == null) {
            return;
        }

        String nomAuteur = auteurCommentaire != null
                ? auteurCommentaire.nomComplet()
                : "Utilisateur n°" + commentaire.getIdAuteur();

        CommentaireEvent event = new CommentaireEvent(
                1,
                "MS6",
                "ms6:commentaire:" + commentaire.getIdCommentaire(),
                "COMMENT_ADDED",
                post.getIdPost(),
                post.getTitre(),
                commentaire.getIdCommentaire(),
                commentaire.getIdAuteur(),
                nomAuteur,
                post.getIdAuteur(),
                Instant.now()
        );

        CompletableFuture.runAsync(() -> {
            try {
                kafka.send(topic, String.valueOf(post.getIdPost()), event)
                        .whenComplete((res, ex) -> {
                            if (ex != null) {
                                log.warn("Publication Kafka différée (eventId={}) : {}", event.eventId(), ex.getMessage());
                            } else if (res != null) {
                                log.info("Événement Kafka publié : topic={} eventId={} recipientId={} offset={}",
                                        topic, event.eventId(), event.recipientId(), res.getRecordMetadata().offset());
                            }
                        });
            } catch (RuntimeException ex) {
                log.warn("Broker Kafka indisponible pour eventId={} : {}", event.eventId(), ex.getMessage());
            }
        });
    }
}
