package com.guideme.ms4missionsoffers.web.dto;

import com.guideme.ms4missionsoffers.domain.Mission;
import com.guideme.ms4missionsoffers.domain.StatutMission;
import com.guideme.ms4missionsoffers.domain.TypePrestation;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalTime;

public record MissionReponse(Long id, Long createurId, String titre, String description, String lieu,
                            LocalDate dateDebut, LocalDate dateFin, StatutMission statut, String langue,
                            TypePrestation typePrestation, Integer nombreProfessionnels,
                            int nombreGuides, int nombreChauffeurs,
                             BigDecimal tarifGuide, BigDecimal tarifChauffeur,
                             Integer dureeInvitationMinutes, LocalTime heureDebut) {
    public static MissionReponse de(Mission mission) {
        return new MissionReponse(mission.getId(), mission.getCreateurId(), mission.getTitre(),
                mission.getDescription(), mission.getLieu(), mission.getDateDebut(), mission.getDateFin(),
                mission.getStatut(), mission.getLangue(), mission.getTypePrestation(), mission.getNombreProfessionnels(),
                mission.placesPour(TypePrestation.GUIDE), mission.placesPour(TypePrestation.CHAUFFEUR),
                mission.tarifPour(TypePrestation.GUIDE), mission.tarifPour(TypePrestation.CHAUFFEUR),
                mission.getDureeInvitationMinutes(), mission.getHeureDebut());
    }
}
