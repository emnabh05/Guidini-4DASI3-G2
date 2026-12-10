package com.guideme.ms6posts.messaging;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Ligne de la table commentaire_event_outbox : événement écrit dans la même transaction
 * que l'enregistrement du commentaire, puis supprimé après confirmation de Kafka.
 */
@Entity
@Table(name = "commentaire_event_outbox")
public class EvenementOutbox {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 64)
    private String cle;

    // Pas de @Lob : sur MySQL/MariaDB il produisait une colonne tinytext (255 caractères),
    // trop petite pour l'événement JSON. Avec cette longueur, Hibernate crée un "text" sur MySQL et un varchar sur H2.
    @Column(nullable = false, length = 65535)
    private String payload;

    @Column(nullable = false)
    private Instant creeLe;

    protected EvenementOutbox() {
    }

    public EvenementOutbox(String cle, String payload) {
        this.cle = cle;
        this.payload = payload;
        this.creeLe = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getCle() {
        return cle;
    }

    public String getPayload() {
        return payload;
    }

    public Instant getCreeLe() {
        return creeLe;
    }
}
