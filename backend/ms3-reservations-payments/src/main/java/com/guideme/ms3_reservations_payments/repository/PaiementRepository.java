package com.guideme.ms3_reservations_payments.repository;

import com.guideme.ms3_reservations_payments.entity.Paiement;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;
import java.util.Optional;

public interface PaiementRepository extends JpaRepository<Paiement, Long> {

    java.util.Optional<Paiement> findByCleIdempotence(String cleIdempotence);

    List<Paiement> findByIdReservation(Long idReservation);

    boolean existsByIdReservationAndStatut(Long idReservation, StatutPaiement statut);

    Optional<Paiement> findFirstByIdReservationOrderByDatePaiementDesc(Long idReservation);

    List<Paiement> findByIdReservationAndStatut(Long idReservation, StatutPaiement statut);

    @Query(value = """
            SELECT COALESCE(SUM(p.montant_don), 0),
                   COALESCE(SUM(r.nombre_places), 0)
            FROM paiements p
            JOIN reservations r ON r.id_reservation = p.id_reservation
            WHERE p.arrondi_accepte = TRUE
              AND p.montant_don > 0
              AND (p.statut = 'VALIDE'
                   OR (p.mode = 'ESPECES' AND p.statut = 'EN_ATTENTE' AND r.statut = 'CONFIRMEE'))
            """, nativeQuery = true)
    List<Object[]> calculerImpactDons();
}
