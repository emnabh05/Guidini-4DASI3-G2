package com.guideme.ms5airecommendations.messaging;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Evenement publie par MS6 sur ms6.commentaire.events (champs utiles a MS5 seulement). */
@JsonIgnoreProperties(ignoreUnknown = true)
public record EvenementCommentaire(String eventId, String eventType, Long postId, String postTitle,
                                   Long auteurCommentaireId, String timestamp) {
}
