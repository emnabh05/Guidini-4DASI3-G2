package com.guideme.ms4missionsoffers.web.dto;

import com.guideme.ms4missionsoffers.domain.StatutInvitation;
import java.math.BigDecimal;

public record ReponseInvitationDemande(StatutInvitation statut, BigDecimal tarifPropose) {
}
