package com.guideme.ms6posts.messaging;

import com.guideme.ms6posts.client.Ms1UsersClient;
import com.guideme.ms6posts.dto.CommentaireRequest;
import com.guideme.ms6posts.dto.CommentaireResponse;
import com.guideme.ms6posts.dto.PostRequest;
import com.guideme.ms6posts.dto.PostResponse;
import com.guideme.ms6posts.enums.StatutPost;
import com.guideme.ms6posts.repository.CommentaireRepository;
import com.guideme.ms6posts.repository.PostRepository;
import com.guideme.ms6posts.service.CommentaireService;
import com.guideme.ms6posts.service.PostService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

/** Tests d'intégration de la Transactional Outbox sur base H2. */
@SpringBootTest(properties = {
        "ms6.kafka.enabled=true",
        "spring.task.scheduling.enabled=false",
        "spring.kafka.admin.auto-create=false"
})
class OutboxIntegrationTest {

    @Autowired PostService postService;
    @Autowired CommentaireService commentaireService;
    @Autowired PostRepository postRepository;
    @Autowired CommentaireRepository commentaireRepository;
    @Autowired EvenementOutboxRepository outboxRepository;
    @Autowired TransactionTemplate tx;
    @Autowired JsonMapper mapper;

    @MockitoBean
    Ms1UsersClient ms1UsersClient;

    @BeforeEach
    void nettoyer() {
        outboxRepository.deleteAll();
        commentaireRepository.deleteAll();
        postRepository.deleteAll();

        when(ms1UsersClient.consulterUtilisateur(1L))
                .thenReturn(new Ms1UsersClient.UtilisateurDto(1L, "Ben Ali", "Aziz", "TOURISTE", "ACTIF"));
        when(ms1UsersClient.consulterUtilisateur(2L))
                .thenReturn(new Ms1UsersClient.UtilisateurDto(2L, "Trabelsi", "Sarra", "GUIDE", "ACTIF"));
    }

    @Test
    void commentaireSurPostDAutreEcritUneLigneOutbox() {
        PostResponse post = postService.creerPost(1L, new PostRequest("Djerba", "Plage", null, StatutPost.PUBLIE));

        CommentaireResponse com = commentaireService.ajouterCommentaire(
                post.idPost(), 2L, new CommentaireRequest("Magnifique !", null));

        List<EvenementOutbox> lignes = outboxRepository.findTop50ByOrderByIdAsc();
        assertEquals(1, lignes.size());
        assertEquals(String.valueOf(post.idPost()), lignes.get(0).getCle());

        JsonNode json = mapper.readTree(lignes.get(0).getPayload());
        assertEquals(1, json.get("schemaVersion").asInt());
        assertEquals("MS6", json.get("source").asString());
        assertEquals("ms6:commentaire:" + com.idCommentaire(), json.get("eventId").asString());
        assertEquals("COMMENT_ADDED", json.get("eventType").asString());
        assertEquals(post.idPost(), json.get("postId").asLong());
        assertEquals("Djerba", json.get("postTitle").asString());
        assertEquals(com.idCommentaire(), json.get("commentaireId").asLong());
        assertEquals(2L, json.get("auteurCommentaireId").asLong());
        assertEquals("Sarra Trabelsi", json.get("auteurCommentaireNom").asString());
        assertEquals(1L, json.get("recipientId").asLong());
        assertTrue(json.get("timestamp").isString());
        assertDoesNotThrow(() -> Instant.parse(json.get("timestamp").asString()));
    }

    @Test
    void commentaireSurSonProprePostNEcritAucuneLigneOutbox() {
        PostResponse post = postService.creerPost(1L, new PostRequest("Djerba", "Plage", null, StatutPost.PUBLIE));

        commentaireService.ajouterCommentaire(post.idPost(), 1L, new CommentaireRequest("Mon propre avis", null));

        assertEquals(0, outboxRepository.count());
        assertEquals(1, commentaireRepository.count());
    }

    @Test
    void transactionAnnuleeNEcritAucuneLigneOutbox() {
        PostResponse post = postService.creerPost(1L, new PostRequest("Djerba", "Plage", null, StatutPost.PUBLIE));

        assertThrows(IllegalStateException.class, () -> tx.executeWithoutResult(status -> {
            commentaireService.ajouterCommentaire(post.idPost(), 2L, new CommentaireRequest("Sera annulé", null));
            throw new IllegalStateException("Échec simulé après ajout");
        }));

        assertEquals(0, outboxRepository.count());
        assertEquals(0, commentaireRepository.count());
    }
}
