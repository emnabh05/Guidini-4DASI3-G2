package com.guideme.ms3_reservations_payments.dto;

import jakarta.validation.constraints.Size;

public record AnnulationRequest(@Size(max = 500) String motif) {
}
