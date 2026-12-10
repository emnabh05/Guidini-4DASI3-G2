package com.guideme.ms5airecommendations.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.util.List;

/** Offre touristique de MS2 (un ensemble de produits). */
@JsonIgnoreProperties(ignoreUnknown = true)
public record OffreDto(Long idOffre, String titre, String description, List<ProduitDto> produits) {
}
