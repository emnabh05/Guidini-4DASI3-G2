package com.guideme.ms1users.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.time.LocalDateTime;

/** Champs utiles d'un produit ou d'une offre de MS2 (une offre n'a pas de categorie). */
@JsonIgnoreProperties(ignoreUnknown = true)
public record PublicationDto(
        String titre,
        String categorie,
        String statut,
        Long proprietaireId,
        Long validatedBy,
        String motifRefus,
        LocalDateTime createdAt
) {}
