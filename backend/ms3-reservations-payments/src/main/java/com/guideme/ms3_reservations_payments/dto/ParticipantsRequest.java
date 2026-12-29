package com.guideme.ms3_reservations_payments.dto;

import jakarta.validation.constraints.NotEmpty;
import com.guideme.ms3_reservations_payments.validation.ParticipantsValides;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;

import java.util.List;

@ParticipantsValides
public record ParticipantsRequest(
        @NotEmpty List<String> participants,
        Integer nombreAdultes,
        Integer nombreEnfants,
        TypeReservation typeReservation,
        Long idActivite,
        Long idOffre
) {
    public ParticipantsRequest(List<String> participants) {
        this(participants, null, null, null, null, null);
    }
}
