package com.guideme.ms3_reservations_payments.messaging;

import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.entity.ReservationOutboxEvent;
import com.guideme.ms3_reservations_payments.service.ReservationOutboxService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;

@Component
@RequiredArgsConstructor
public class ReservationEventPublisher {

    private final ReservationOutboxService outboxService;

    public void publierReservationConfirmee(Reservation reservation, StatutPaiement statutPaiement) {
        ReservationOutboxEvent event = ReservationOutboxEvent.reservationConfirmee(
                reservation.getIdReservation(),
                reservation.getIdClient(),
                reservation.getNombrePlaces(),
                reservation.getMontantTotal(),
                LocalDateTime.now(), statutPaiement);
        outboxService.enregistrer(event);
    }

    public void publierReservationAnnulee(Reservation reservation, StatutPaiement statutPaiement,
                                          boolean remboursementEffectue) {
        outboxService.enregistrer(ReservationOutboxEvent.reservationAnnulee(
                reservation.getIdReservation(), reservation.getIdClient(), reservation.getNombrePlaces(),
                reservation.getMontantTotal(), reservation.getDateAnnulation(), statutPaiement,
                remboursementEffectue, reservation.getMotifAnnulation()));
    }
}
