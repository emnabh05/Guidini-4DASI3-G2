package com.guideme.ms3_reservations_payments.client.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.util.List;

/** Projection d'une offre publiee et des capacites de ses produits MS2. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record OffreCatalogueResponse(
        Long idOffre,
        BigDecimal prixGlobal,
        List<ProduitCatalogueResponse> produits,
        Long proprietaireId
) {
}
