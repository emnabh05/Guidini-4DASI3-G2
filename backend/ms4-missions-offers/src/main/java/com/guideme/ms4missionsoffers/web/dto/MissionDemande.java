package com.guideme.ms4missionsoffers.web.dto;

import com.guideme.ms4missionsoffers.domain.TypePrestation;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;

public record MissionDemande(String titre, String description, String lieu,
                             LocalDate dateDebut, LocalDate dateFin, String langue,
                             TypePrestation typePrestation, Integer nombreProfessionnels,
                             Integer nombreGuides, Integer nombreChauffeurs,
                             BigDecimal tarifGuide, BigDecimal tarifChauffeur,
                             Integer dureeInvitationMinutes, LocalTime heureDebut) {
    public int placesPour(TypePrestation type) {
        if (nombreGuides != null || nombreChauffeurs != null) {
            Integer quota = type == TypePrestation.GUIDE ? nombreGuides : nombreChauffeurs;
            return quota == null ? 0 : quota;
        }
        return type == typePrestation && nombreProfessionnels != null ? nombreProfessionnels : 0;
    }
}
