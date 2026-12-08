package com.guideme.ms3_reservations_payments.client.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;

/** Projection des seules informations MS2 dont MS3 a besoin. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record ProduitCatalogueResponse(
        Long idProduit,
        BigDecimal prixAdulte,
        Integer capaciteMax
) {
}
