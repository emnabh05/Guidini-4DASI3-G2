package com.guideme.ms4missionsoffers.web.dto;

import com.guideme.ms4missionsoffers.domain.TypePrestation;
import java.time.LocalDate;

public record MissionDemande(String titre, String description, String lieu,
                             LocalDate dateDebut, LocalDate dateFin, String langue,
                             TypePrestation typePrestation, Integer nombreProfessionnels,
                             Integer nombreGuides, Integer nombreChauffeurs) {
    public int placesPour(TypePrestation type) {
        if (nombreGuides != null || nombreChauffeurs != null) {
            Integer quota = type == TypePrestation.GUIDE ? nombreGuides : nombreChauffeurs;
            return quota == null ? 0 : quota;
        }
        return type == typePrestation && nombreProfessionnels != null ? nombreProfessionnels : 0;
    }
}
