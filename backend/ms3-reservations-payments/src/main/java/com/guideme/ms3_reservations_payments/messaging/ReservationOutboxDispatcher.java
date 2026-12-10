package com.guideme.ms3_reservations_payments.messaging;

import com.guideme.ms3_reservations_payments.entity.ReservationOutboxEvent;
import com.guideme.ms3_reservations_payments.service.ReservationOutboxService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.kafka.core.KafkaTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
@Slf4j
public class ReservationOutboxDispatcher {

    private final ReservationOutboxService outboxService;
    private final KafkaTemplate<String, ReservationConfirmeeEvent> kafkaTemplate;

    @Value("${ms3.kafka.topic.reservation-confirmee:reservation.confirmee}")
    private String topic;

    @Value("${ms3.kafka.outbox.batch-size:20}")
    private int batchSize;

    @Scheduled(fixedDelayString = "${ms3.kafka.outbox.poll-interval-ms:5000}")
    public void envoyerEvenementsEnAttente() {
        for (ReservationOutboxEvent event : outboxService.evenementsAEnvoyer(batchSize)) {
            kafkaTemplate.send(topic, event.getIdReservation().toString(), event.versEvenement())
                    .whenComplete((resultat, erreur) -> {
                        if (erreur != null) {
                            log.warn("Publication Kafka échouée pour la réservation {} ; nouvelle tentative planifiée",
                                    event.getIdReservation(), erreur);
                            outboxService.reporterApresEchec(event.getId(), erreur);
                        } else {
                            outboxService.marquerPublie(event.getId());
                            log.info("Événement Kafka {} publié sur {} (partition {})",
                                    event.getIdReservation(), topic, resultat.getRecordMetadata().partition());
                        }
                    });
        }
    }
}
