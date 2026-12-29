package com.guideme.ms5airecommendations.service;

import com.guideme.ms5airecommendations.client.PostClient;
import com.guideme.ms5airecommendations.client.PostDto;
import com.guideme.ms5airecommendations.domain.EvenementTraite;
import com.guideme.ms5airecommendations.domain.Interaction;
import com.guideme.ms5airecommendations.domain.TypeInteraction;
import com.guideme.ms5airecommendations.messaging.EvenementCommentaire;
import com.guideme.ms5airecommendations.repository.EvenementTraiteRepository;
import com.guideme.ms5airecommendations.repository.InteractionRepository;
import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.Objects;
import java.util.Set;

/** Un commentaire sur une publication de MS6 compte comme un interet pour les themes de cette publication. */
@Service
public class CommentaireService {

    private static final Logger log = LoggerFactory.getLogger(CommentaireService.class);

    private final PostClient posts;
    private final MoteurFil moteur;
    private final CentreInteretService centres;
    private final InteractionRepository interactions;
    private final EvenementTraiteRepository traites;

    public CommentaireService(PostClient posts, MoteurFil moteur, CentreInteretService centres,
                              InteractionRepository interactions, EvenementTraiteRepository traites) {
        this.posts = posts;
        this.moteur = moteur;
        this.centres = centres;
        this.interactions = interactions;
        this.traites = traites;
    }

    public void traiter(EvenementCommentaire e) {
        if (!"COMMENT_ADDED".equals(e.eventType()) || e.eventId() == null || e.auteurCommentaireId() == null
                || traites.existsById(e.eventId())) {
            return;
        }
        Set<String> themes = moteur.themesDuTexte(texteDuPost(e), centres.lister());
        LocalDateTime date = date(e.timestamp());
        interactions.saveAll(themes.stream()
                .map(theme -> new Interaction(e.auteurCommentaireId(), TypeInteraction.COMMENTAIRE, theme, date))
                .toList());
        traites.save(new EvenementTraite(e.eventId()));
        log.info("Commentaire {} pris en compte, themes : {}", e.eventId(), themes);
    }

    /** L'evenement ne contient que le titre : le contenu est lu dans MS6, sans bloquer s'il est injoignable. */
    private String texteDuPost(EvenementCommentaire e) {
        String titre = Objects.toString(e.postTitle(), "");
        if (e.postId() == null) {
            return titre;
        }
        try {
            PostDto post = posts.post(e.postId());
            return titre + " " + Objects.toString(post.contenu(), "");
        } catch (FeignException | IllegalStateException erreur) {
            log.warn("Publication {} illisible, titre seul utilise : {}", e.postId(), erreur.getMessage());
            return titre;
        }
    }

    private static LocalDateTime date(String timestamp) {
        try {
            return LocalDateTime.ofInstant(Instant.parse(Objects.toString(timestamp, "")), ZoneId.systemDefault());
        } catch (DateTimeParseException e) {
            return LocalDateTime.now();
        }
    }
}
