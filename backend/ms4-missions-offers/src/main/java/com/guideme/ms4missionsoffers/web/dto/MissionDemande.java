package com.guideme.ms4missionsoffers.web.dto;

import com.guideme.ms4missionsoffers.domain.TypePrestation;
import java.time.LocalDate;

public record MissionDemande(String titre, String description, String lieu,
                             LocalDate dateDebut, LocalDate dateFin, String langue,
                             TypePrestation typePrestation, Integer nombreProfessionnels) {
}
