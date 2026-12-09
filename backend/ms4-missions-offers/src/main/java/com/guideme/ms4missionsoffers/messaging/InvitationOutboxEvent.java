package com.guideme.ms4missionsoffers.messaging;

import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "invitation_outbox")
public class InvitationOutboxEvent {
    @Id
    private Long invitationId;
    private Long missionId;
    private Long professionnelId;
    private Instant creeLe;

    protected InvitationOutboxEvent() {
    }

    public InvitationOutboxEvent(Long invitationId, Long missionId, Long professionnelId) {
        this.invitationId = invitationId;
        this.missionId = missionId;
        this.professionnelId = professionnelId;
        this.creeLe = Instant.now();
    }

    public Long getInvitationId() {
        return invitationId;
    }

    InvitationCreee versMessage() {
        return new InvitationCreee(invitationId, missionId, professionnelId, creeLe);
    }

    record InvitationCreee(Long invitationId, Long missionId, Long professionnelId, Instant creeLe) {
    }
}
