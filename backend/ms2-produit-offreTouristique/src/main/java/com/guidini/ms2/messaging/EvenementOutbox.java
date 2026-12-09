package com.guidini.ms2.messaging;

import jakarta.persistence.*;
import java.time.Instant;

/**
 * Ligne de la table product_event_outbox : un evenement a envoyer a Kafka. Elle est ecrite dans la meme
 * transaction que le changement de statut, puis supprimee une fois Kafka a confirme la reception.
 */
@Entity
@Table(name = "product_event_outbox")
public class EvenementOutbox {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true, length = 64)
    private String eventId;

    @Column(nullable = false, length = 64)
    private String cle;

    @Column(nullable = false, length = 4000)
    private String payload;

    @Column(nullable = false)
    private Instant creeLe;

    protected EvenementOutbox() {
    }

    public EvenementOutbox(String eventId, String cle, String payload) {
        this.eventId = eventId;
        this.cle = cle;
        this.payload = payload;
        this.creeLe = Instant.now();
    }

    public Long getId() {
        return id;
    }

    public String getEventId() {
        return eventId;
    }

    public String getCle() {
        return cle;
    }

    public String getPayload() {
        return payload;
    }
}
