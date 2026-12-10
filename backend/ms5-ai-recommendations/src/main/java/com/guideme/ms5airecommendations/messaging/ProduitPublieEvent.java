package com.guideme.ms5airecommendations.messaging;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/** Evenement recu quand MS2 publie un produit ou une offre au catalogue. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record ProduitPublieEvent(Long idProduit, String titre, String description, String categorie,
                                 String sousCategorie, String destination) {
}
