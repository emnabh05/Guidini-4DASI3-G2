package com.guideme.ms5airecommendations.web;

import com.guideme.ms5airecommendations.domain.Theme;
import com.guideme.ms5airecommendations.domain.TypeInteraction;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * texte : mots recherches, commentaire ou titre et contenu du post aime.
 * idProduit : activite de MS2 concernee. theme : si l'appelant le connait deja.
 */
public record DemandeInteraction(
        @NotNull TypeInteraction type,
        @Size(max = 5000) String texte,
        Long idProduit,
        Theme theme
) {
    @AssertTrue(message = "Indiquer au moins texte, idProduit ou theme.")
    public boolean isSujetRenseigne() {
        return (texte != null && !texte.isBlank()) || idProduit != null || theme != null;
    }
}
