package com.guideme.ms4missionsoffers.domain;

import java.math.BigDecimal;

public final class Tarif {
    private Tarif() {}

    public static void verifier(BigDecimal prix) {
        if (prix == null || prix.signum() <= 0 || prix.scale() > 3 || prix.compareTo(BigDecimal.valueOf(1_000_000_000)) >= 0) {
            throw new IllegalArgumentException("Indiquez un tarif positif inférieur à un milliard de DT, avec trois décimales au maximum.");
        }
    }
}
