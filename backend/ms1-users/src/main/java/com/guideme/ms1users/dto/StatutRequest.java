package com.guideme.ms1users.dto;

import com.guideme.ms1users.entity.StatutUtilisateur;
import jakarta.validation.constraints.NotNull;

public record StatutRequest(@NotNull(message = "Le statut est obligatoire") StatutUtilisateur statut) {}
