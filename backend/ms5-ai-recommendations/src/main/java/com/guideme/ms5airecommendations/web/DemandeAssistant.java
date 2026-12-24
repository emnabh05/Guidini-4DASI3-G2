package com.guideme.ms5airecommendations.web;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

/** Demande ecrite librement par le touriste. */
public record DemandeAssistant(
        @NotNull @Positive Long idTouriste,
        @NotBlank @Size(max = 500) String message,
        @Min(1) @Max(10) Integer limite
) {}
