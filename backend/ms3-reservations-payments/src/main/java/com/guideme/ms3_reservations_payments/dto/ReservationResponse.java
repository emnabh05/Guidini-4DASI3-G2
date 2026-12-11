package com.guideme.ms3_reservations_payments.dto;

import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record ReservationResponse(
        Long idReservation,
        String numeroReservation,
        Long idClient,
        TypeReservation typeReservation,
        Long idActivite,
        Long idOffre,
        Integer nombrePlaces,
        List<String> participants,
        BigDecimal montantTotal,
        LocalDateTime dateReservation,
        LocalDateTime dateExperience,
        StatutReservation statut,
        LocalDateTime dateAnnulation,
        String motifAnnulation,
        StatutPaiement statutPaiement
) {
    public static ReservationResponse from(Reservation r, StatutPaiement paiement) {
        return new ReservationResponse(
                r.getIdReservation(), r.getNumeroReservation(), r.getIdClient(), r.getTypeReservation(),
                r.getIdActivite(), r.getIdOffre(), r.getNombrePlaces(),
                List.copyOf(r.getParticipants()), r.getMontantTotal(),
                r.getDateReservation(), r.getDateExperience(), r.getStatut(),
                r.getDateAnnulation(), r.getMotifAnnulation(), paiement);
    }
}
