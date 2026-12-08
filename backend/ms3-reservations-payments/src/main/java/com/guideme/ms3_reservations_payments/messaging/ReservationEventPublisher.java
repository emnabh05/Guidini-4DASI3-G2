package com.guideme.ms3_reservations_payments.messaging;

import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.entity.ReservationOutboxEvent;
import com.guideme.ms3_reservations_payments.service.ReservationOutboxService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

@Component
@RequiredArgsConstructor
public class ReservationEventPublisher {

    private final ReservationOutboxService outboxService;

    public void publierReservationConfirmee(Reservation reservation) {
        ReservationOutboxEvent event = ReservationOutboxEvent.reservationConfirmee(
                reservation.getIdReservation(),
                reservation.getIdClient(),
                reservation.getNombrePlaces(),
                reservation.getMontantTotal(),
                LocalDateTime.now());
        outboxService.enregistrer(event);
    }
}
