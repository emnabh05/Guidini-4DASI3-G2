package com.guideme.ms6posts.dto;

import com.guideme.ms6posts.entity.Commentaire;

import java.time.LocalDateTime;

public record CommentaireResponse(
        Long idCommentaire,
        Long idPost,
        Long idAuteur,
        String auteurNom,
        String auteurPrenom,
        String auteurNomComplet,
        String auteurRole,
        String auteurInitiales,
        String contenu,
        LocalDateTime dateCreation,
        Long idCommentaireParent
) {
    public static CommentaireResponse from(Commentaire c) {
        return from(c, AuteurInfo.of(c.getIdAuteur(), c.getAuteurNom(), c.getAuteurPrenom(), c.getAuteurRole()));
    }

    public static CommentaireResponse from(Commentaire c, AuteurInfo auteur) {
        AuteurInfo info = auteur != null
                ? auteur
                : AuteurInfo.of(c.getIdAuteur(), c.getAuteurNom(), c.getAuteurPrenom(), c.getAuteurRole());
        return new CommentaireResponse(
                c.getIdCommentaire(),
                c.getIdPost(),
                c.getIdAuteur(),
                info.nom(),
                info.prenom(),
                info.nomComplet(),
                info.role(),
                info.initiales(),
                c.getContenu(),
                c.getDateCreation(),
                c.getIdCommentaireParent()
        );
    }
}
