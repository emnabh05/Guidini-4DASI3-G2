package com.guideme.ms5airecommendations.domain;

import jakarta.persistence.*;

import java.time.Instant;

/** Evenement Kafka deja traite : MS2 peut envoyer deux fois le meme (livraison "au moins une fois"). */
@Entity
@Table(name = "evenements_traites")
public class EvenementTraite {

    @Id
    @Column(length = 64)
    private String eventId;

    private Instant dateTraitement;

    protected EvenementTraite() {
    }

    public EvenementTraite(String eventId) {
        this.eventId = eventId;
        this.dateTraitement = Instant.now();
    }
}
