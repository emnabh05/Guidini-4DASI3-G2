package com.guideme.ms6posts.dto;

import com.guideme.ms6posts.entity.Post;
import com.guideme.ms6posts.enums.StatutPost;

import java.time.LocalDateTime;

public record PostResponse(
        Long idPost,
        Long idAuteur,
        String auteurNom,
        String auteurPrenom,
        String auteurNomComplet,
        String auteurRole,
        String auteurInitiales,
        String titre,
        String contenu,
        String imageUrl,
        LocalDateTime dateCreation,
        LocalDateTime dateModification,
        StatutPost statut,
        long nombreCommentaires,
        int nombreLikes
) {
    public PostResponse(
            Long idPost,
            Long idAuteur,
            String auteurNom,
            String auteurPrenom,
            String auteurNomComplet,
            String auteurRole,
            String auteurInitiales,
            String titre,
            String contenu,
            String imageUrl,
            LocalDateTime dateCreation,
            LocalDateTime dateModification,
            StatutPost statut,
            long nombreCommentaires
    ) {
        this(idPost, idAuteur, auteurNom, auteurPrenom, auteurNomComplet, auteurRole, auteurInitiales,
                titre, contenu, imageUrl, dateCreation, dateModification, statut, nombreCommentaires, 0);
    }

    public static PostResponse from(Post p) {
        return from(p, AuteurInfo.of(p.getIdAuteur(), p.getAuteurNom(), p.getAuteurPrenom(), p.getAuteurRole()), 0L);
    }

    public static PostResponse from(Post p, AuteurInfo auteur, long nombreCommentaires) {
        AuteurInfo info = auteur != null
                ? auteur
                : AuteurInfo.of(p.getIdAuteur(), p.getAuteurNom(), p.getAuteurPrenom(), p.getAuteurRole());
        return new PostResponse(
                p.getIdPost(),
                p.getIdAuteur(),
                info.nom(),
                info.prenom(),
                info.nomComplet(),
                info.role(),
                info.initiales(),
                p.getTitre(),
                p.getContenu(),
                p.getImageUrl(),
                p.getDateCreation(),
                p.getDateModification(),
                p.getStatut(),
                nombreCommentaires,
                p.getNombreLikes()
        );
    }
}
