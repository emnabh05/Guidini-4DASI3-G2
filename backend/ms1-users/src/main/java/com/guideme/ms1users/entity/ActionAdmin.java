package com.guideme.ms1users.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

/** Une decision d'un administrateur sur un compte. Pas de cle etrangere : la trace survit a la suppression du compte. */
@Entity
@Table(name = "ms1_actions_admin")
@Getter @Setter
@NoArgsConstructor @AllArgsConstructor
@Builder
public class ActionAdmin {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idAction;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, columnDefinition = "varchar(40)")
    private TypeActionAdmin type;

    @Column(nullable = false)
    private Long idAdmin;

    /** Compte concerne par la decision, et son nom au moment de la decision. */
    @Column(nullable = false)
    private Long idUtilisateur;

    @Column(nullable = false)
    private String nomUtilisateur;

    @Column(length = 600)
    private String detail;

    @Column(nullable = false, updatable = false)
    private LocalDateTime dateAction;

    @PrePersist
    void onCreate() {
        if (dateAction == null) dateAction = LocalDateTime.now();
    }
}
