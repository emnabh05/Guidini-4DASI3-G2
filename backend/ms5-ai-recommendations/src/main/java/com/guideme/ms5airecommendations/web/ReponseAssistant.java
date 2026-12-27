package com.guideme.ms5airecommendations.web;

import java.math.BigDecimal;
import java.util.List;

/** source = IA (modele de langage) ou SECOURS (moteur de score, quand l'IA est indisponible). */
public record ReponseAssistant(Source source, String reponse, List<Proposition> propositions) {

    public enum Source { IA, SECOURS, GUIDE }

    public record Proposition(Long idProduit, String titre, String destination, String categorie,
                              BigDecimal prix, String raison) {}
}
