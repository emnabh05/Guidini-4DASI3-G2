package com.guideme.ms5airecommendations.service;

import java.math.BigDecimal;
import java.util.List;

/** Criteres effectifs, apres fusion de la demande et du profil MS1. Tous facultatifs. */
public record Criteres(
        String destination,
        String categorie,
        BigDecimal budgetMax,
        List<String> preferences,
        String langue,
        boolean accessiblePMR
) {}
