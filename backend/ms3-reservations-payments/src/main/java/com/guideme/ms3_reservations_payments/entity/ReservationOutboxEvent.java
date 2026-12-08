package com.guideme.ms3_reservations_payments.entity;

import com.guideme.ms3_reservations_payments.messaging.ReservationConfirmeeEvent;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Lob;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.NoArgsConstructor;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "reservation_outbox_events",
        indexes = @Index(name = "idx_outbox_dispatch", columnList = "statut,nextTentativeAt,createdAt"),
        uniqueConstraints = @UniqueConstraint(name = "uk_outbox_reservation_event",
                columnNames = {"idReservation", "typeEvenement"}))
@Getter
@NoArgsConstructor
public class ReservationOutboxEvent {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long idReservation;

    @Column(nullable = false)
    private Long idClient;

    @Column(nullable = false)
    private Integer nombrePlaces;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal montantTotal;

    @Column(nullable = false)
    private LocalDateTime dateConfirmation;

    @Column(nullable = false, length = 80)
    private String typeEvenement = "RESERVATION_CONFIRME";

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatutOutbox statut = StatutOutbox.EN_ATTENTE;

    @Column(nullable = false)
    private int nombreTentatives;

    @Column(nullable = false)
    private LocalDateTime createdAt;

    @Column(nullable = false)
    private LocalDateTime nextTentativeAt;

    private LocalDateTime publishedAt;

    @Lob
    private String derniereErreur;

    public static ReservationOutboxEvent reservationConfirmee(
            Long idReservation, Long idClient, Integer nombrePlaces,
            BigDecimal montantTotal, LocalDateTime dateConfirmation) {
        ReservationOutboxEvent event = new ReservationOutboxEvent();
        event.idReservation = idReservation;
        event.idClient = idClient;
        event.nombrePlaces = nombrePlaces;
        event.montantTotal = montantTotal;
        event.dateConfirmation = dateConfirmation;
        return event;
    }

    @PrePersist
    void initialiserDates() {
        LocalDateTime maintenant = LocalDateTime.now();
        if (createdAt == null) createdAt = maintenant;
        if (nextTentativeAt == null) nextTentativeAt = maintenant;
    }

    public ReservationConfirmeeEvent versEvenement() {
        return new ReservationConfirmeeEvent(idReservation, idClient, nombrePlaces,
                montantTotal, dateConfirmation);
    }

    public void marquerPublie(LocalDateTime datePublication) {
        statut = StatutOutbox.PUBLIE;
        publishedAt = datePublication;
        derniereErreur = null;
    }

    public void reporterApresEchec(String erreur, LocalDateTime prochaineTentative) {
        nombreTentatives++;
        nextTentativeAt = prochaineTentative;
        derniereErreur = erreur.length() > 4000 ? erreur.substring(0, 4000) : erreur;
    }
}
