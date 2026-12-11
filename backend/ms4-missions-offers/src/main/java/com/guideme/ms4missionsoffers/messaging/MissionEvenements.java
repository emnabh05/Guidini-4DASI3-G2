package com.guideme.ms4missionsoffers.messaging;

import com.guideme.ms4missionsoffers.domain.Invitation;
import com.guideme.ms4missionsoffers.domain.Mission;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.util.UUID;

@Component
public class MissionEvenements {
    private final MissionOutboxRepository outbox;

    MissionEvenements(MissionOutboxRepository outbox) {
        this.outbox = outbox;
    }

    public void ajouter(MissionEventType type, Mission mission, Invitation invitation, Long expediteur, Long destinataire) {
        if (destinataire == null || destinataire <= 0) return;
        outbox.save(new MissionOutboxEvent(new MissionEvent(UUID.randomUUID(), type, 1, "MS4",
                mission.getId(), invitation == null ? null : invitation.getId(), expediteur, destinataire,
                mission.getTitre(), invitation == null ? null : invitation.getTarifPropose(),
                mission.getStatut().name(), Instant.now())));
    }
}
