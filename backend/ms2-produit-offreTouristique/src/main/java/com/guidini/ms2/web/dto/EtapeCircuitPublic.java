package com.guidini.ms2.web.dto;

import com.guidini.ms2.domain.*;
import java.math.BigDecimal;
import java.time.*;
import java.util.List;

/** Projection publique : aucun champ de validation administrative. */
public record EtapeCircuitPublic(
    Long idEtape,
    Integer numeroJour,
    Integer ordre,
    String lieu,
    LocalTime heureDebut,
    LocalTime heureFin,
    Double distanceKm,
    String description,
    Long idProduit,
    Double latitude,
    Double longitude,
    String titre,
    TypeEtape type,
    Integer dureeMinutes,
    Boolean tempsFort,
    Boolean optionnelle,
    String imageUrl
) {
    public static EtapeCircuitPublic de(EtapeCircuit source) {
        return new EtapeCircuitPublic(
            source.getIdEtape(),
            source.getNumeroJour(),
            source.getOrdre(),
            source.getLieu(),
            source.getHeureDebut(),
            source.getHeureFin(),
            source.getDistanceKm(),
            source.getDescription(),
            source.getIdProduit(),
            source.getLatitude(),
            source.getLongitude(),
            source.getTitre(),
            source.getType(),
            source.getDureeMinutes(),
            source.getTempsFort(),
            source.getOptionnelle(),
            source.getImageUrl());
    }
}
