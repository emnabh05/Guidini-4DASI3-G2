package com.guideme.ms4missionsoffers.web.dto;

import com.guideme.ms4missionsoffers.domain.TypePrestation;
import java.math.BigDecimal;
import java.time.LocalDate;

public record OffreDemande(BigDecimal tarifPropose, String message, String services, String localisation,
                           String langue, TypePrestation typePrestation, LocalDate disponibleDu, LocalDate disponibleAu) {
}
