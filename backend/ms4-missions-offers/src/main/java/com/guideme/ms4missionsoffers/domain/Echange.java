package com.guideme.ms4missionsoffers.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import java.math.BigDecimal;
import java.time.Instant;

@Embeddable
public record Echange(@Enumerated(EnumType.STRING) Action action, Long auteurId,
                      @Column(precision = 12, scale = 3) BigDecimal montant, Instant horodatage) {
    public enum Action { PROPOSER, ACCEPTER, REFUSER, RETIRER }
}
