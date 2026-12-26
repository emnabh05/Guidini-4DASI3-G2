package com.guideme.ms4missionsoffers.web.dto;

import com.guideme.ms4missionsoffers.domain.OffrePrestation;
import com.guideme.ms4missionsoffers.domain.StatutOffre;
import com.guideme.ms4missionsoffers.domain.TypePrestation;
import java.math.BigDecimal;
import java.time.LocalDate;

public record OffreReponse(Long id, Long prestataireId, BigDecimal tarifPropose, String message,
                           StatutOffre statut, String services, String localisation, String langue,
                           TypePrestation typePrestation, LocalDate disponibleDu, LocalDate disponibleAu, Vehicule vehicule) {
    public static OffreReponse de(OffrePrestation offre, Vehicule vehicule) {
        return new OffreReponse(offre.getId(), offre.getPrestataireId(), offre.getTarifPropose(),
                offre.getMessage(), offre.getStatut(), offre.getServices(), offre.getLocalisation(),
                offre.getLangue(), offre.getTypePrestation(), offre.getDisponibleDu(), offre.getDisponibleAu(), vehicule);
    }
}
