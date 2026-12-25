package com.guideme.ms3_reservations_payments.dto;

import jakarta.validation.constraints.NotEmpty;
import com.guideme.ms3_reservations_payments.validation.ParticipantsValides;

import java.util.List;

@ParticipantsValides
public record ParticipantsRequest(
        @NotEmpty List<String> participants
) {
}
