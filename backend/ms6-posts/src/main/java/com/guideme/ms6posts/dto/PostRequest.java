package com.guideme.ms6posts.dto;

import com.guideme.ms6posts.enums.StatutPost;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Corps de création d'une publication : l'auteur est lu exclusivement depuis X-User-Id. */
public record PostRequest(
        @NotBlank @Size(max = 255) String titre,
        @NotBlank String contenu,
        @Size(max = 255) String imageUrl,
        StatutPost statut,
        @Size(max = 100) String auteurNom,
        @Size(max = 100) String auteurPrenom,
        @Size(max = 40) String auteurRole
) {
    public PostRequest(String titre, String contenu, String imageUrl, StatutPost statut) {
        this(titre, contenu, imageUrl, statut, null, null, null);
    }
}
