package com.guideme.ms4missionsoffers.messaging;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface MissionOutboxRepository extends JpaRepository<MissionOutboxEvent, Long> {
    List<MissionOutboxEvent> findTop20ByOrderByIdAsc();
    boolean existsByInvitationIdAndEventType(Long invitationId, MissionEventType eventType);
}
