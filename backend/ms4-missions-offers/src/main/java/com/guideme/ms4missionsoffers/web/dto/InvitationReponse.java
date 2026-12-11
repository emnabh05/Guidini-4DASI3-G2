package com.guideme.ms4missionsoffers.web.dto;

import com.guideme.ms4missionsoffers.domain.Invitation;
import com.guideme.ms4missionsoffers.domain.StatutInvitation;
import com.guideme.ms4missionsoffers.domain.TypePrestation;
import java.math.BigDecimal;
import java.time.Instant;

public record InvitationReponse(Long id, MissionReponse mission, Long prestataireId, String message,
                                StatutInvitation statut, BigDecimal tarifPropose, Instant notifieeLe,
                                TypePrestation typeProfessionnel) {
    public static InvitationReponse de(Invitation invitation) {
        return new InvitationReponse(invitation.getId(), MissionReponse.de(invitation.getMission()),
                invitation.getPrestataireId(), invitation.getMessage(), invitation.getStatut(),
                invitation.getTarifPropose(), invitation.getNotifieeLe(), invitation.getTypeProfessionnel());
    }
}
