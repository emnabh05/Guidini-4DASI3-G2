package com.guideme.ms3_reservations_payments.dto;

import jakarta.validation.constraints.NotNull;

import java.time.LocalDate;

/** Nouveau jour choisi par le touriste pour le prélèvement du solde. */
public record DatePrelevementRequest(@NotNull(message = "La date du prélèvement est obligatoire.") LocalDate date) {
}
