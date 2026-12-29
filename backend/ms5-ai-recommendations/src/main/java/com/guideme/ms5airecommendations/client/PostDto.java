package com.guideme.ms5airecommendations.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Publication de MS6. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record PostDto(Long idPost, String titre, String contenu) {
}
