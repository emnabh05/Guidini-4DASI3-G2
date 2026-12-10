package com.guideme.ms4missionsoffers.messaging;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InvitationOutboxRepository extends JpaRepository<InvitationOutboxEvent, Long> {
    List<InvitationOutboxEvent> findTop20ByOrderByInvitationIdAsc();
}
