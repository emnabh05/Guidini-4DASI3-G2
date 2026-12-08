package com.guideme.ms3_reservations_payments.messaging;

import com.guideme.ms3_reservations_payments.entity.Reservation;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;

@Component
@RequiredArgsConstructor
@Slf4j
public class ReservationEventPublisher {

    private final KafkaTemplate<String, ReservationConfirmeeEvent> kafkaTemplate;
    private final ApplicationEventPublisher applicationEventPublisher;

    @Value("${ms3.kafka.topic.reservation-confirmee:reservation.confirmee}")
    private String topic;

    public void publierReservationConfirmee(Reservation reservation) {
        ReservationConfirmeeEvent event = new ReservationConfirmeeEvent(
                reservation.getIdReservation(),
                reservation.getIdClient(),
                reservation.getNombrePlaces(),
                reservation.getMontantTotal(),
                LocalDateTime.now());
        applicationEventPublisher.publishEvent(event);
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void envoyerApresCommit(ReservationConfirmeeEvent event) {
        kafkaTemplate.send(topic, event.idReservation().toString(), event)
                .whenComplete((resultat, erreur) -> {
                    if (erreur != null) {
                        log.error("Échec de publication Kafka pour la réservation {}",
                                event.idReservation(), erreur);
                    } else {
                        log.info("Événement Kafka {} publié sur {} (partition {})",
                                event.idReservation(), topic, resultat.getRecordMetadata().partition());
                    }
                });
    }
}
