package com.guideme.ms4missionsoffers.web.dto;

import com.guideme.ms4missionsoffers.domain.Invitation;
import com.guideme.ms4missionsoffers.domain.StatutInvitation;
import com.guideme.ms4missionsoffers.domain.TypePrestation;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import com.guideme.ms4missionsoffers.domain.Echange;

public record InvitationReponse(Long id, MissionReponse mission, Long prestataireId, String message,
                                StatutInvitation statut, BigDecimal tarifPropose, Instant notifieeLe,
                                TypePrestation typeProfessionnel, BigDecimal tarifInitial, BigDecimal tarifFinal,
                                boolean attendAgence, List<Echange> historique,
                                Instant dateExpiration, Instant expireeLe, Invitation.Origine origineInvitation,
                                Long offreId, Instant retenueLe, boolean selectionAnnulee, String nomCandidat) {
    public static InvitationReponse de(Invitation invitation) {
        return new InvitationReponse(invitation.getId(), MissionReponse.de(invitation.getMission()),
                invitation.getPrestataireId(), invitation.getMessage(), invitation.getStatut(),
                invitation.getTarifPropose(), invitation.getNotifieeLe(), invitation.getTypeProfessionnel(),
                invitation.getTarifInitial(), invitation.getTarifFinal(), invitation.attendAgence(), invitation.getHistorique(),
                invitation.getDateExpiration(), invitation.getExpireeLe(), invitation.getOrigineInvitation(),
                invitation.getOffreId(), invitation.getRetenueLe(), invitation.isSelectionAnnulee(), invitation.getNomCandidat());
    }
}
