package com.guideme.ms3_reservations_payments.dto;

import java.math.BigDecimal;

public record ReservationModificationResponse(
        ReservationResponse reservation,
        BigDecimal montantSupplementaire,
        BigDecimal montantRemboursement
) {
}
