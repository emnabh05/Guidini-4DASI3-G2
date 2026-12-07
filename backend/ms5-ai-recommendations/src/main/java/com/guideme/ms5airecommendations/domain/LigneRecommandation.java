package com.guideme.ms5airecommendations.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.math.BigDecimal;

/** Copie du produit au moment de la recommandation, pour un historique stable. */
@Embeddable
public record LigneRecommandation(
        Long idProduit,
        String titre,
        String destination,
        String categorie,
        @Column(precision = 12, scale = 2) BigDecimal prix,
        int score,
        @Column(length = 1000) String raisons
) {}
