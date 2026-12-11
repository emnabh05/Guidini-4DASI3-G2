package com.guideme.ms3_reservations_payments.messaging;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;

public record ReservationConfirmeeEvent(
        String source,
        String eventType,
        Long idReservation,
        Long idClient,
        Integer nombrePlaces,
        BigDecimal montantTotal,
        LocalDateTime dateConfirmation,
        StatutPaiement statutPaiement,
        boolean remboursementEffectue,
        String motifAnnulation
) {
}
