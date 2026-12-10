package com.guideme.ms5airecommendations.messaging;

/** Evenement emis pour prevenir un touriste qu'une nouvelle offre correspond a ses interets. */
public record NotificationOffreEvent(Long idTouriste, String typeRessource, Long idProduit, String titre, String destination,
                                     String theme, String message) {
}
