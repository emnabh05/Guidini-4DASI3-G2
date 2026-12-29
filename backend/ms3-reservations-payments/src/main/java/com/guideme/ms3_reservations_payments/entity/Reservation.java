package com.guideme.ms3_reservations_payments.entity;

import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

@Entity
@Table(name = "reservations")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Reservation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idReservation;

    private Long idClient;

    @Column(unique = true, length = 20)
    private String numeroReservation;

    @Column(name = "jeton_billet", unique = true, length = 36)
    private String jetonBillet;

    @Enumerated(EnumType.STRING)
    private TypeReservation typeReservation;

    private Long idActivite;

    private Long idOffre;

    private Integer nombrePlaces;

    @ElementCollection
    @CollectionTable(name = "reservation_participants",
            joinColumns = @JoinColumn(name = "id_reservation"))
    @Column(name = "participant")
    @Builder.Default
    private List<String> participants = new ArrayList<>();

    private BigDecimal montantTotal;

    private LocalDateTime dateReservation;

    private LocalDateTime dateExperience;

    private LocalDateTime dateLimitePaiement;

    private LocalDateTime datePrelevement;

    private LocalDateTime dateExpiration;

    private Integer nombreAdultes;

    private Integer nombreEnfants;

    private LocalDateTime dateAnnulation;

    @Column(length = 500)
    private String motifAnnulation;

    @Column(precision = 10, scale = 3)
    private BigDecimal montantRemboursementEnAttente;

    private LocalDateTime dateRemboursementPrevue;

    @Column(precision = 10, scale = 3)
    private BigDecimal montantSupplementaireEnAttente;

    @Enumerated(EnumType.STRING)
    private StatutReservation statut;

    @Version
    private Long version;

    public void confirmer() {
        this.statut = StatutReservation.CONFIRMEE;
    }

    public void annuler() {
        this.statut = StatutReservation.ANNULEE;
        this.dateAnnulation = LocalDateTime.now();
    }

    public void expirer() {
        this.statut = StatutReservation.EXPIREE;
    }

    /** Espèces : `heures` après la réservation, sans jamais dépasser le début de l'activité. */
    public LocalDateTime calculerLimiteEspeces(long heures) {
        LocalDateTime limite = dateReservation.plusHours(heures);
        return dateExperience != null && dateExperience.isBefore(limite) ? dateExperience : limite;
    }

    @PrePersist
    void avantCreation() {
        if (dateReservation == null) {
            dateReservation = LocalDateTime.now();
        }
        if (statut == null) {
            statut = StatutReservation.EN_ATTENTE_PAIEMENT;
        }
        if (jetonBillet == null || jetonBillet.isBlank()) {
            jetonBillet = UUID.randomUUID().toString();
        }
    }

}
