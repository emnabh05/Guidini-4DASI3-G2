package com.guideme.ms3_reservations_payments.dto;

import java.math.BigDecimal;

public record PaiementImpactResponse(
        BigDecimal totalDons,
        long nombreVoyageursSolidaires
) {}
