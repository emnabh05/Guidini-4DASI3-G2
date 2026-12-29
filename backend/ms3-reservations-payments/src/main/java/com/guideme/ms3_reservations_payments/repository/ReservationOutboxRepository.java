package com.guideme.ms3_reservations_payments.repository;

import com.guideme.ms3_reservations_payments.entity.ReservationOutboxEvent;
import com.guideme.ms3_reservations_payments.entity.StatutOutbox;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface ReservationOutboxRepository extends JpaRepository<ReservationOutboxEvent, Long> {

    java.util.Optional<ReservationOutboxEvent> findByIdReservationAndTypeEvenement(Long idReservation, String typeEvenement);

    List<ReservationOutboxEvent> findByStatutAndNextTentativeAtLessThanEqualOrderByCreatedAtAsc(
            StatutOutbox statut, LocalDateTime maintenant, Pageable pageable);
}
