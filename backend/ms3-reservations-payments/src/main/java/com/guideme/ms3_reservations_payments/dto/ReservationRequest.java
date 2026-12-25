package com.guideme.ms3_reservations_payments.dto;

import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import com.guideme.ms3_reservations_payments.validation.VoyageursValides;

import java.util.List;
import java.time.LocalDateTime;

@VoyageursValides
public record ReservationRequest(
        @NotNull Long idClient,
        @NotNull TypeReservation typeReservation,
        Long idActivite,
        Long idOffre,
        @NotNull @Min(1) Integer nombrePlaces,
        @NotEmpty List<String> participants,
        LocalDateTime dateExperience,
        @Min(0) Integer nombreAdultes,
        @Min(0) Integer nombreEnfants
) {
    public ReservationRequest(Long idClient, TypeReservation typeReservation, Long idActivite, Long idOffre,
                              Integer nombrePlaces, List<String> participants, LocalDateTime dateExperience) {
        this(idClient, typeReservation, idActivite, idOffre, nombrePlaces, participants, dateExperience,
                nombrePlaces, 0);
    }
}
