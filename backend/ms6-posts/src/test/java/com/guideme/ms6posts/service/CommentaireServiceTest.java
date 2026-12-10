package com.guideme.ms6posts.service;

import com.guideme.ms6posts.dto.AuteurInfo;
import com.guideme.ms6posts.dto.CommentaireRequest;
import com.guideme.ms6posts.dto.CommentaireResponse;
import com.guideme.ms6posts.dto.CommentaireUpdateRequest;
import com.guideme.ms6posts.entity.Commentaire;
import com.guideme.ms6posts.entity.Post;
import com.guideme.ms6posts.enums.StatutPost;
import com.guideme.ms6posts.exception.ConflictException;
import com.guideme.ms6posts.exception.ForbiddenException;
import com.guideme.ms6posts.messaging.CommentaireEventProducer;
import com.guideme.ms6posts.repository.CommentaireRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CommentaireServiceTest {

    @Mock
    private CommentaireRepository commentaireRepository;

    @Mock
    private PostService postService;

    @Mock
    private AuteurService auteurService;

    @Mock
    private CommentaireEventProducer eventProducer;

    private CommentaireService commentaireService;

    @BeforeEach
    void setUp() {
        commentaireService = new CommentaireService(commentaireRepository, postService, auteurService, eventProducer);
    }

    @Test
    void ajouterCommentaire_publieEvenementKafkaEtEnrichitAuteur() {
        Post post = new Post();
        post.setIdPost(42L);
        post.setIdAuteur(9L);
        post.setTitre("Découverte de Tozeur");
        post.setStatut(StatutPost.PUBLIE);

        AuteurInfo auteur = AuteurInfo.of(3L, "Ben Ali", "Aziz", "TOURISTE");
        when(postService.trouver(42L)).thenReturn(post);
        when(auteurService.verifierEtResoudre(3L, null, null, null)).thenReturn(auteur);
        when(commentaireRepository.save(any(Commentaire.class))).thenAnswer(inv -> {
            Commentaire c = inv.getArgument(0);
            c.setIdCommentaire(100L);
            return c;
        });

        CommentaireResponse res = commentaireService.ajouterCommentaire(42L, 3L, new CommentaireRequest("Superbe photo !", null));

        assertEquals(100L, res.idCommentaire());
        assertEquals(3L, res.idAuteur());
        assertEquals("Aziz Ben Ali", res.auteurNomComplet());
        verify(eventProducer).publierNouveauCommentaire(eq(post), any(Commentaire.class), eq(auteur));
    }

    @Test
    void ajouterCommentaire_refuseSurBrouillon() {
        Post brouillon = new Post();
        brouillon.setIdPost(42L);
        brouillon.setStatut(StatutPost.BROUILLON);
        when(postService.trouver(42L)).thenReturn(brouillon);

        assertThrows(ConflictException.class, () ->
                commentaireService.ajouterCommentaire(42L, 3L, new CommentaireRequest("Test", null)));
        verifyNoInteractions(eventProducer);
    }

    @Test
    void modifierCommentaire_refuseSiAutreUtilisateur() {
        Commentaire c = new Commentaire();
        c.setIdCommentaire(11L);
        c.setIdAuteur(3L);
        c.setContenu("Ancien");
        c.setDateCreation(LocalDateTime.now());
        when(commentaireRepository.findById(11L)).thenReturn(Optional.of(c));

        assertThrows(ForbiddenException.class, () ->
                commentaireService.modifierCommentaire(11L, new CommentaireUpdateRequest("Hack"), 8L));
    }
}
