package com.guideme.ms6posts.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Corps de création d'un commentaire : l'auteur est lu exclusivement depuis X-User-Id. */
public record CommentaireRequest(
        @NotBlank String contenu,
        Long idCommentaireParent,
        @Size(max = 100) String auteurNom,
        @Size(max = 100) String auteurPrenom,
        @Size(max = 40) String auteurRole
) {
    public CommentaireRequest(String contenu, Long idCommentaireParent) {
        this(contenu, idCommentaireParent, null, null, null);
    }
}
