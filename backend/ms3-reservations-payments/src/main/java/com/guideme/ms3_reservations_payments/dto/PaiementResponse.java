package com.guideme.ms3_reservations_payments.dto;

import com.guideme.ms3_reservations_payments.entity.Paiement;
import com.guideme.ms3_reservations_payments.enums.ModePaiement;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public record PaiementResponse(
        Long idPaiement,
        Long idReservation,
        BigDecimal montant,
        ModePaiement mode,
        String marqueCarte,
        String quatreDerniersChiffres,
        LocalDateTime datePaiement,
        StatutPaiement statut,
        boolean arrondiAccepte,
        BigDecimal montantDon,
        String associationId,
        boolean acompte20
) {
    public static PaiementResponse from(Paiement p) {
        return new PaiementResponse(
                p.getIdPaiement(), p.getIdReservation(), p.getMontant(),
                p.getMode(), p.getMarqueCarte(), p.getQuatreDerniersChiffres(), p.getDatePaiement(), p.getStatut(),
                p.isArrondiAccepte(), p.getMontantDon() == null ? BigDecimal.ZERO : p.getMontantDon(),
                p.getAssociationId(), p.isAcompte20());
    }
}
