package com.guideme.ms6posts.messaging;

import java.time.Instant;

/** Événement publié sur Kafka lors de l'ajout d'un commentaire, pour notification de l'auteur du post via MS7. */
public record CommentaireEvent(
        int schemaVersion,
        String source,
        String eventId,
        String eventType,
        Long postId,
        String postTitle,
        Long commentaireId,
        Long auteurCommentaireId,
        String auteurCommentaireNom,
        Long recipientId,
        Instant timestamp
) {}
