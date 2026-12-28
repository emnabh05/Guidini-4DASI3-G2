package com.guideme.ms3_reservations_payments.entity;

import com.guideme.ms3_reservations_payments.enums.ModePaiement;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import jakarta.persistence.*;
import lombok.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "paiements")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Paiement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idPaiement;

    @Column(nullable = false)
    private Long idReservation;

    private BigDecimal montant;

    @Column(nullable = false)
    private boolean arrondiAccepte;

    @Column(nullable = false)
    private boolean acompte20;

    @Column(precision = 10, scale = 3)
    private BigDecimal montantDon;

    @Column(length = 100)
    private String associationId;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private ModePaiement mode;

    private LocalDateTime datePaiement;

    @Enumerated(EnumType.STRING)
    @JdbcTypeCode(SqlTypes.VARCHAR)
    private StatutPaiement statut;

    @Column(length = 20)
    private String marqueCarte;

    @Column(length = 4)
    private String quatreDerniersChiffres;

    @Column(unique = true, length = 64)
    private String cleIdempotence;

    @PrePersist
    void avantCreation() {
        if (datePaiement == null) {
            datePaiement = LocalDateTime.now();
        }
        if (statut == null) {
            statut = StatutPaiement.EN_ATTENTE;
        }
    }
}
