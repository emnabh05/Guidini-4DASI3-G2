package com.guideme.ms6posts.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CommentaireRequest(
        @NotNull Long idAuteur,
        @NotBlank String contenu,
        Long idCommentaireParent,
        @Size(max = 100) String auteurNom,
        @Size(max = 100) String auteurPrenom,
        @Size(max = 40) String auteurRole
) {
    public CommentaireRequest(Long idAuteur, String contenu, Long idCommentaireParent) {
        this(idAuteur, contenu, idCommentaireParent, null, null, null);
    }
}
