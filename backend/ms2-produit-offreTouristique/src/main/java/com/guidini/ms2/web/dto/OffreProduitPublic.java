package com.guidini.ms2.web.dto;

import com.guidini.ms2.domain.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;

/** Projection publique : aucun champ de validation administrative. */
public record OffreProduitPublic(
    Long idOffre,
    String titre,
    String description,
    BigDecimal prixGlobal,
    LocalDate dateDebut,
    LocalDate dateFin,
    String inclus,
    String nonInclus,
    String conditions,
    StatutPublication statut,
    Long proprietaireId,
    LocalDateTime createdAt,
    LocalDateTime updatedAt,
    List<ProduitPublic> produits
) {
    public static OffreProduitPublic de(OffreProduit source) {
        return new OffreProduitPublic(
            source.getIdOffre(),
            source.getTitre(),
            source.getDescription(),
            source.getPrixGlobal(),
            source.getDateDebut(),
            source.getDateFin(),
            source.getInclus(),
            source.getNonInclus(),
            source.getConditions(),
            source.getStatut(),
            source.getProprietaireId(),
            source.getCreatedAt(),
            source.getUpdatedAt(),
            source.getProduits().stream().map(ProduitPublic::de).toList());
    }
}
