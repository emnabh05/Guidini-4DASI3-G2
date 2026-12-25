package com.guideme.ms3_reservations_payments.client.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.math.BigDecimal;
import java.time.LocalDate;

/** Projection des seules informations MS2 dont MS3 a besoin. */
@JsonIgnoreProperties(ignoreUnknown = true)
public record ProduitCatalogueResponse(
        Long idProduit,
        BigDecimal prixAdulte,
        Integer capaciteMax,
        BigDecimal prixEnfant,
        LocalDate datePrevue,
        Long proprietaireId
) {
    public ProduitCatalogueResponse(Long idProduit, BigDecimal prixAdulte, Integer capaciteMax) {
        this(idProduit, prixAdulte, capaciteMax, null, null, null);
    }
}
