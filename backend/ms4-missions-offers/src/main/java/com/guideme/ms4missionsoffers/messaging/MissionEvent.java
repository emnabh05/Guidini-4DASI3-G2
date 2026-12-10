package com.guideme.ms4missionsoffers.messaging;

import com.fasterxml.jackson.annotation.JsonFormat;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.UUID;

public record MissionEvent(UUID eventId, MissionEventType eventType, int schemaVersion, String source,
                           Long missionId, Long invitationId, Long senderId, Long recipientId,
                           String missionTitle, BigDecimal proposedPrice, String missionStatus,
                           @JsonFormat(shape = JsonFormat.Shape.STRING) Instant timestamp) {
}
