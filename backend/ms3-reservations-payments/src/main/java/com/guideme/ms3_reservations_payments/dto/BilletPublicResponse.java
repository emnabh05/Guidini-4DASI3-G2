package com.guideme.ms3_reservations_payments.dto;

import com.guideme.ms3_reservations_payments.enums.ModePaiement;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

/** Informations minimales nécessaires pour présenter un billet via son lien secret. */
public record BilletPublicResponse(
        String numeroReservation,
        TypeReservation typeReservation,
        Long idActivite,
        Long idOffre,
        Integer nombrePlaces,
        List<String> participants,
        BigDecimal montantTotal,
        LocalDateTime dateExperience,
        StatutPaiement statutPaiement,
        ModePaiement modePaiement,
        BigDecimal montantPaye,
        BigDecimal montantRestant,
        boolean arrondiAccepte,
        BigDecimal montantDon
) {}
