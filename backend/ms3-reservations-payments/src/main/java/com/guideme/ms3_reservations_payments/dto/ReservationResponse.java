package com.guideme.ms3_reservations_payments.dto;

import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import com.guideme.ms3_reservations_payments.enums.ModePaiement;
import com.guideme.ms3_reservations_payments.entity.Paiement;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record ReservationResponse(
        Long idReservation,
        String numeroReservation,
        String jetonBillet,
        Long idClient,
        TypeReservation typeReservation,
        Long idActivite,
        Long idOffre,
        Integer nombrePlaces,
        Integer nombreAdultes,
        Integer nombreEnfants,
        List<String> participants,
        BigDecimal montantTotal,
        LocalDateTime dateReservation,
        LocalDateTime dateExperience,
        LocalDateTime dateExpiration,
        LocalDateTime dateLimitePaiement,
        LocalDateTime datePrelevement,
        StatutReservation statut,
        LocalDateTime dateAnnulation,
        String motifAnnulation,
        StatutPaiement statutPaiement,
        ModePaiement modePaiement,
        boolean arrondiAccepte,
        BigDecimal montantDon,
        String associationId,
        BigDecimal montantRemboursementEnAttente,
        LocalDateTime dateRemboursementPrevue,
        BigDecimal montantSupplementaireEnAttente
) {
    public static ReservationResponse from(Reservation r, Paiement paiement) {
        return new ReservationResponse(
                r.getIdReservation(), r.getNumeroReservation(), r.getJetonBillet(), r.getIdClient(), r.getTypeReservation(),
                r.getIdActivite(), r.getIdOffre(), r.getNombrePlaces(),
                r.getNombreAdultes(), r.getNombreEnfants(), List.copyOf(r.getParticipants()), r.getMontantTotal(),
                r.getDateReservation(), r.getDateExperience(), r.getDateExpiration(),
                r.getDateLimitePaiement(), r.getDatePrelevement(), r.getStatut(),
                r.getDateAnnulation(), r.getMotifAnnulation(),
                paiement == null ? null : paiement.getStatut(), paiement == null ? null : paiement.getMode(),
                paiement != null && paiement.isArrondiAccepte(),
                paiement == null || paiement.getMontantDon() == null ? BigDecimal.ZERO : paiement.getMontantDon(),
                paiement == null ? null : paiement.getAssociationId(),
                r.getMontantRemboursementEnAttente(), r.getDateRemboursementPrevue(),
                r.getMontantSupplementaireEnAttente());
    }
}
