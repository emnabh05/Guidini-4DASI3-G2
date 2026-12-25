package com.guideme.ms3_reservations_payments.dto;

import com.guideme.ms3_reservations_payments.enums.TypeReservation;

import java.math.BigDecimal;

public record DisponibiliteResponse(
        TypeReservation typeReservation,
        Long idActivite,
        Long idOffre,
        BigDecimal prixUnitaire,
        BigDecimal prixEnfant,
        java.time.LocalDate datePrevue,
        long capaciteTotale,
        long placesReservees,
        long placesDisponibles
) {
}
