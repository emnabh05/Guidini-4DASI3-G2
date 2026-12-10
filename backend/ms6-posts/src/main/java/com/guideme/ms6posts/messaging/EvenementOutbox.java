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

    @Lob
    @Column(nullable = false)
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
