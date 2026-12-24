package com.guideme.ms1users.dto;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;

public record ReservationDto(
        Long idReservation,
        Long idClient,
        String typeReservation,
        Long idActivite,
        Long idOffre,
        Integer nombrePlaces,
        List<String> participants,
        BigDecimal montantTotal,
        LocalDateTime dateReservation,
        String statut
) {}