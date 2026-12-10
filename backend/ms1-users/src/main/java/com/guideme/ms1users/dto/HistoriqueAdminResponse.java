package com.guideme.ms1users.dto;

import java.util.List;

public record HistoriqueAdminResponse(
        List<HistoriqueUtilisateurDto> utilisateurs,
        List<String> sourcesIndisponibles
) {}