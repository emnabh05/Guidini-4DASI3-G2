package com.guideme.ms5airecommendations.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;

/** Sous-ensemble des champs d'un produit MS2 utiles a la recommandation. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record ProduitDto(
        Long idProduit,
        String titre,
        String description,
        String categorie,
        String sousCategorie,
        String destination,
        BigDecimal prixAdulte,
        String langues,
        Boolean accessiblePMR
) {}
