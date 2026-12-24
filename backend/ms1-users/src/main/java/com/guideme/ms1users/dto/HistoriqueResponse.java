package com.guideme.ms1users.dto;

import java.util.List;

public record HistoriqueResponse(
        Long idUtilisateur,
        List<ReservationDto> reservations,
        List<String> sourcesIndisponibles
) {}