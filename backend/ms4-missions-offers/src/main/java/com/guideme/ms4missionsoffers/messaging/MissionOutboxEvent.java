package com.guideme.ms4missionsoffers.messaging;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "mission_event_outbox")
public class MissionOutboxEvent {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private UUID eventId;
    @Enumerated(EnumType.STRING)
    @org.hibernate.annotations.JdbcTypeCode(org.hibernate.type.SqlTypes.VARCHAR)
    private MissionEventType eventType;
    private Long missionId;
    private Long invitationId;
    private Long senderId;
    private Long recipientId;
    private String missionTitle;
    @Column(precision = 12, scale = 3)
    private BigDecimal proposedPrice;
    private String missionStatus;
    private Instant timestamp;

    protected MissionOutboxEvent() {
    }

    MissionOutboxEvent(MissionEvent event) {
        eventId = event.eventId();
        eventType = event.eventType();
        missionId = event.missionId();
        invitationId = event.invitationId();
        senderId = event.senderId();
        recipientId = event.recipientId();
        missionTitle = event.missionTitle();
        proposedPrice = event.proposedPrice();
        missionStatus = event.missionStatus();
        timestamp = event.timestamp();
    }

    Long id() {
        return id;
    }

    MissionEvent message() {
        return new MissionEvent(eventId, eventType, 1, "MS4", missionId, invitationId, senderId,
                recipientId, missionTitle, proposedPrice, missionStatus, timestamp);
    }
}
