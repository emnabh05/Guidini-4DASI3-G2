package com.guideme.ms5airecommendations.web;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record DemandeRecommandation(
        @NotNull @Positive Long idTouriste,
        @Size(max = 100) String destination,
        Categorie categorie,
        @Positive BigDecimal budgetMax,
        @Size(max = 500) String preferences,
        Boolean accessiblePMR,
        @Min(1) @Max(20) Integer limite
) {
    /** Memes valeurs que CategorieProduit dans MS2. */
    public enum Categorie { ACTIVITE, CIRCUIT }
}
