package com.guideme.ms3_reservations_payments.repository;

import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface ReservationRepository extends JpaRepository<Reservation, Long> {

    List<Reservation> findByIdClient(Long idClient);

    java.util.Optional<Reservation> findByJetonBillet(String jetonBillet);

    List<Reservation> findByStatut(StatutReservation statut);

    List<Reservation> findByStatutAndDateReservationBefore(StatutReservation statut, LocalDateTime date);

    List<Reservation> findByStatutAndDateExpirationBefore(StatutReservation statut, LocalDateTime date);

    List<Reservation> findByStatutAndDateLimitePaiementLessThanEqual(StatutReservation statut, LocalDateTime date);

    List<Reservation> findByStatutAndDatePrelevementLessThanEqual(StatutReservation statut, LocalDateTime date);

    @Query("select coalesce(sum(r.nombrePlaces), 0L) from Reservation r "
            + "where r.typeReservation = :type and r.idActivite = :idActivite and r.statut in :statuts")
    long sommePlacesReserveesPourActivite(@Param("type") TypeReservation type,
                                         @Param("idActivite") Long idActivite,
                                         @Param("statuts") List<StatutReservation> statuts);

    @Query("select coalesce(sum(r.nombrePlaces), 0L) from Reservation r "
            + "where r.typeReservation = :type and r.idOffre = :idOffre and r.statut in :statuts")
    long sommePlacesReserveesPourOffre(@Param("type") TypeReservation type,
                                       @Param("idOffre") Long idOffre,
                                       @Param("statuts") List<StatutReservation> statuts);
}
