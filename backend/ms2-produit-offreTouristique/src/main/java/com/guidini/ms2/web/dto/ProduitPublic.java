package com.guidini.ms2.web.dto;

import com.guidini.ms2.domain.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;

/** Projection publique : aucun champ de validation administrative. */
public record ProduitPublic(
    Long idProduit,
    String titre,
    String description,
    CategorieProduit categorie,
    String sousCategorie,
    String destination,
    String adresse,
    String pointRendezVous,
    String lieuDepart,
    String lieuArrivee,
    Integer dureeMinutes,
    Integer dureeJours,
    Double distanceKm,
    String transport,
    String niveauDifficulte,
    BigDecimal prixAdulte,
    BigDecimal prixEnfant,
    Integer capaciteMin,
    Integer capaciteMax,
    Integer ageMinimum,
    String langues,
    Boolean accessiblePMR,
    String inclus,
    String nonInclus,
    String conditions,
    StatutPublication statut,
    Long proprietaireId,
    LocalDateTime createdAt,
    LocalDateTime updatedAt,
    String equipement,
    String imagePrincipale,
    String videoUrl,
    List<EtapeCircuitPublic> etapes,
    Double latitude,
    Double longitude
) {
    public static ProduitPublic de(Produit source) {
        return new ProduitPublic(
            source.getIdProduit(),
            source.getTitre(),
            source.getDescription(),
            source.getCategorie(),
            source.getSousCategorie(),
            source.getDestination(),
            source.getAdresse(),
            source.getPointRendezVous(),
            source.getLieuDepart(),
            source.getLieuArrivee(),
            source.getDureeMinutes(),
            source.getDureeJours(),
            source.getDistanceKm(),
            source.getTransport(),
            source.getNiveauDifficulte(),
            source.getPrixAdulte(),
            source.getPrixEnfant(),
            source.getCapaciteMin(),
            source.getCapaciteMax(),
            source.getAgeMinimum(),
            source.getLangues(),
            source.getAccessiblePMR(),
            source.getInclus(),
            source.getNonInclus(),
            source.getConditions(),
            source.getStatut(),
            source.getProprietaireId(),
            source.getCreatedAt(),
            source.getUpdatedAt(),
            source.getEquipement(),
            source.getImagePrincipale(),
            source.getVideoUrl(),
            source.getCategorie() == CategorieProduit.CIRCUIT ? source.getEtapes().stream().map(EtapeCircuitPublic::de).toList() : List.of(),
            source.getLatitude(),
            source.getLongitude());
    }
}
