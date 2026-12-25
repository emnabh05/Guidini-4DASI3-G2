package com.guideme.ms5airecommendations.web;

import java.time.LocalDate;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

public record DemandePromotion(
        @NotNull @Positive Long idProduit,
        @NotNull @Min(1) @Max(90) Integer pourcentage,
        @NotNull LocalDate dateDebut,
        @NotNull LocalDate dateFin
) {}
