package com.guideme.ms3_reservations_payments.entity;

import com.guideme.ms3_reservations_payments.messaging.ReservationConfirmeeEvent;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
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

    @Column(length = 20)
    private String statutPaiement;

    @Column(nullable = false)
    private boolean remboursementEffectue;

    @Column(length = 500)
    private String motifAnnulation;

    @Column(nullable = false, length = 80)
    private String typeEvenement = "RESERVATION_CONFIRMED";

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
            BigDecimal montantTotal, LocalDateTime dateConfirmation, StatutPaiement statutPaiement) {
        ReservationOutboxEvent event = new ReservationOutboxEvent();
        event.idReservation = idReservation;
        event.idClient = idClient;
        event.nombrePlaces = nombrePlaces;
        event.montantTotal = montantTotal;
        event.dateConfirmation = dateConfirmation;
        event.typeEvenement = "RESERVATION_CONFIRMED";
        event.statutPaiement = statutPaiement.name();
        return event;
    }

    public static ReservationOutboxEvent reservationAnnulee(
            Long idReservation, Long idClient, Integer nombrePlaces, BigDecimal montantTotal,
            LocalDateTime dateAnnulation, StatutPaiement statutPaiement,
            boolean remboursementEffectue, String motifAnnulation) {
        ReservationOutboxEvent event = new ReservationOutboxEvent();
        event.idReservation = idReservation;
        event.idClient = idClient;
        event.nombrePlaces = nombrePlaces;
        event.montantTotal = montantTotal;
        event.dateConfirmation = dateAnnulation;
        event.typeEvenement = "RESERVATION_CANCELLED";
        event.statutPaiement = statutPaiement == null ? null : statutPaiement.name();
        event.remboursementEffectue = remboursementEffectue;
        event.motifAnnulation = motifAnnulation;
        return event;
    }

    @PrePersist
    void initialiserDates() {
        LocalDateTime maintenant = LocalDateTime.now();
        if (createdAt == null) createdAt = maintenant;
        if (nextTentativeAt == null) nextTentativeAt = maintenant;
    }

    public ReservationConfirmeeEvent versEvenement() {
        return new ReservationConfirmeeEvent("MS3", typeEvenement, idReservation, idClient, nombrePlaces,
                montantTotal, dateConfirmation,
                statutPaiement == null ? null : StatutPaiement.valueOf(statutPaiement),
                remboursementEffectue, motifAnnulation);
    }

    /** Reprend le contenu du nouvel événement et remet la ligne dans la file d'envoi. */
    public void republier(ReservationOutboxEvent nouveau) {
        nombrePlaces = nouveau.nombrePlaces;
        montantTotal = nouveau.montantTotal;
        dateConfirmation = nouveau.dateConfirmation;
        statutPaiement = nouveau.statutPaiement;
        remboursementEffectue = nouveau.remboursementEffectue;
        motifAnnulation = nouveau.motifAnnulation;
        statut = StatutOutbox.EN_ATTENTE;
        nombreTentatives = 0;
        nextTentativeAt = LocalDateTime.now();
        publishedAt = null;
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
