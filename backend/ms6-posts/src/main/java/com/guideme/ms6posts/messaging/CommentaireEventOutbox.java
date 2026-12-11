package com.guideme.ms6posts.messaging;

import com.guideme.ms6posts.dto.AuteurInfo;
import com.guideme.ms6posts.entity.Commentaire;
import com.guideme.ms6posts.entity.Post;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.util.Objects;

/**
 * Écrit l'événement de commentaire dans la table outbox au sein de la transaction métier :
 * si la transaction échoue, aucune ligne n'est persistée ; si elle réussit, l'envoi Kafka est garanti.
 */
@Service
public class CommentaireEventOutbox {

    private static final Logger log = LoggerFactory.getLogger(CommentaireEventOutbox.class);

    private final EvenementOutboxRepository repository;
    private final JsonMapper mapper;
    private final boolean enabled;

    public CommentaireEventOutbox(
            EvenementOutboxRepository repository,
            JsonMapper mapper,
            @Value("${ms6.kafka.enabled:true}") boolean enabled) {
        this.repository = repository;
        this.mapper = mapper;
        this.enabled = enabled;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void enregistrer(Post post, Commentaire commentaire, AuteurInfo auteur) {
        if (!enabled || post == null || commentaire == null
                || Objects.equals(post.getIdAuteur(), commentaire.getIdAuteur())) {
            return;
        }
        String nomAuteur = auteur != null
                ? auteur.nomComplet()
                : "Utilisateur n°" + commentaire.getIdAuteur();

        CommentaireEvent evenement = CommentaireEvent.nouveauCommentaire(
                post.getIdPost(),
                post.getTitre(),
                commentaire.getIdCommentaire(),
                commentaire.getIdAuteur(),
                nomAuteur,
                post.getIdAuteur()
        );

        String cle = String.valueOf(post.getIdPost());
        String payload = mapper.writeValueAsString(evenement);
        repository.save(new EvenementOutbox(cle, payload));
        log.debug("Événement ajouté à l'outbox : eventId={} postId={} recipientId={}",
                evenement.eventId(), evenement.postId(), evenement.recipientId());
    }
}
