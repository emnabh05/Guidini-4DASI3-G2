package com.guideme.ms5airecommendations.messaging;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * Evenement publie par MS2 sur ms2.product.events (champs utiles a MS5 seulement).
 * eventType reste un texte : un nouveau type cote MS2 ne doit pas casser la lecture.
 */
@JsonIgnoreProperties(ignoreUnknown = true)
public record EvenementMs2(String eventId, String eventType, String resourceType, Long resourceId,
                           String resourceTitle, String category) {
}
