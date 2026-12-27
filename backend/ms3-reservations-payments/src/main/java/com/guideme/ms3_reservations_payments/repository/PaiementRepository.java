package com.guideme.ms3_reservations_payments.repository;

import com.guideme.ms3_reservations_payments.entity.Paiement;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PaiementRepository extends JpaRepository<Paiement, Long> {

    java.util.Optional<Paiement> findByCleIdempotence(String cleIdempotence);

    List<Paiement> findByIdReservation(Long idReservation);

    boolean existsByIdReservationAndStatut(Long idReservation, StatutPaiement statut);

    Optional<Paiement> findFirstByIdReservationOrderByDatePaiementDesc(Long idReservation);
}
