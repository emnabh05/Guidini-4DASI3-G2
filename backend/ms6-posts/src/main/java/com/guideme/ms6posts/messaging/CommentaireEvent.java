package com.guideme.ms6posts.messaging;

import java.time.Instant;

/**
 * Événement publié sur Kafka lors de l'ajout d'un commentaire, pour notification de l'auteur du post via MS7.
 * Le champ timestamp est une chaîne ISO 8601 UTC (ex. 2026-12-10T17:15:00Z).
 */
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
        String timestamp
) {
    public static CommentaireEvent nouveauCommentaire(
            Long postId,
            String postTitle,
            Long commentaireId,
            Long auteurCommentaireId,
            String auteurCommentaireNom,
            Long recipientId) {
        return new CommentaireEvent(
                1,
                "MS6",
                "ms6:commentaire:" + commentaireId,
                "COMMENT_ADDED",
                postId,
                postTitle,
                commentaireId,
                auteurCommentaireId,
                auteurCommentaireNom,
                recipientId,
                Instant.now().toString()
        );
    }
}
