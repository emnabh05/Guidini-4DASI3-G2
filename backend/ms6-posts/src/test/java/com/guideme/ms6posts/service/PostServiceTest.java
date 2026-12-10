package com.guideme.ms6posts.service;

import com.guideme.ms6posts.dto.AuteurInfo;
import com.guideme.ms6posts.dto.PostRequest;
import com.guideme.ms6posts.dto.PostResponse;
import com.guideme.ms6posts.dto.PostUpdateRequest;
import com.guideme.ms6posts.entity.Post;
import com.guideme.ms6posts.enums.PorteePosts;
import com.guideme.ms6posts.enums.StatutPost;
import com.guideme.ms6posts.exception.ForbiddenException;
import com.guideme.ms6posts.exception.UnauthorizedException;
import com.guideme.ms6posts.repository.CommentaireRepository;
import com.guideme.ms6posts.repository.PostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PostServiceTest {

    @Mock
    private PostRepository postRepository;

    @Mock
    private CommentaireRepository commentaireRepository;

    @Mock
    private AuteurService auteurService;

    private PostService postService;

    @BeforeEach
    void setUp() {
        postService = new PostService(postRepository, commentaireRepository, auteurService);
    }

    @Test
    void creerPost_utiliseIdAuteurAuthentifieEtEnrichitDepuisMs1() {
        AuteurInfo auteur = AuteurInfo.of(7L, "Ben Ali", "Aziz", "TOURISTE");
        when(auteurService.verifierEtResoudre(7L, null, null, null)).thenReturn(auteur);
        when(postRepository.save(any(Post.class))).thenAnswer(inv -> {
            Post p = inv.getArgument(0);
            p.setIdPost(10L);
            return p;
        });

        PostResponse res = postService.creerPost(7L, new PostRequest("Carthage", "Super visite", null, StatutPost.PUBLIE));

        assertEquals(10L, res.idPost());
        assertEquals(7L, res.idAuteur());
        assertEquals("Aziz Ben Ali", res.auteurNomComplet());
        assertEquals("TOURISTE", res.auteurRole());
        assertEquals("AB", res.auteurInitiales());
        assertEquals(0L, res.nombreCommentaires());
    }

    @Test
    void creerPost_sansAuthentificationLanceUnauthorized() {
        assertThrows(UnauthorizedException.class, () ->
                postService.creerPost(null, new PostRequest("Carthage", "Super visite", null, StatutPost.PUBLIE)));
    }

    @Test
    void getPosts_tousInclutMesPostsEtPostsPubliesDesAutres() {
        Post monBrouillon = post(1L, 7L, "Mon brouillon", StatutPost.BROUILLON);
        Post autrePublie = post(2L, 9L, "Post de Sarra", StatutPost.PUBLIE);
        when(postRepository.findFeedVisiblePour(7L)).thenReturn(List.of(monBrouillon, autrePublie));
        when(auteurService.resoudreTous(any())).thenReturn(Map.of(
                7L, AuteurInfo.of(7L, "Ben Ali", "Aziz", "TOURISTE"),
                9L, AuteurInfo.of(9L, "Trabelsi", "Sarra", "GUIDE")
        ));
        when(commentaireRepository.compterParPosts(List.of(1L, 2L)))
                .thenReturn(List.<Object[]>of(new Object[]{2L, 3L}));

        List<PostResponse> feed = postService.getPosts(null, 7L, PorteePosts.TOUS);

        assertEquals(2, feed.size());
        assertEquals("Aziz Ben Ali", feed.get(0).auteurNomComplet());
        assertEquals(0L, feed.get(0).nombreCommentaires());
        assertEquals("Sarra Trabelsi", feed.get(1).auteurNomComplet());
        assertEquals("GUIDE", feed.get(1).auteurRole());
        assertEquals(3L, feed.get(1).nombreCommentaires());
    }

    @Test
    void getPosts_miensEtAutresFiltrentCorrectement() {
        Post monPost = post(1L, 7L, "À moi", StatutPost.BROUILLON);
        Post autrePost = post(2L, 9L, "Aux autres", StatutPost.PUBLIE);

        when(postRepository.findByIdAuteurOrderByDateCreationDesc(7L)).thenReturn(List.of(monPost));
        when(postRepository.findByIdAuteurNotAndStatutOrderByDateCreationDesc(7L, StatutPost.PUBLIE))
                .thenReturn(List.of(autrePost));
        when(auteurService.resoudreTous(any())).thenReturn(Map.of());
        when(commentaireRepository.compterParPosts(any())).thenReturn(List.of());

        List<PostResponse> miens = postService.getPosts(null, 7L, PorteePosts.MIENS);
        List<PostResponse> autres = postService.getPosts(null, 7L, PorteePosts.AUTRES);

        assertEquals(1, miens.size());
        assertEquals(7L, miens.get(0).idAuteur());
        assertEquals(1, autres.size());
        assertEquals(9L, autres.get(0).idAuteur());
        assertTrue(postService.getPosts(StatutPost.BROUILLON, 7L, PorteePosts.AUTRES).isEmpty());
    }

    @Test
    void modifierEtSupprimer_verifientProprietaireEtAdmin() {
        Post postAutre = post(5L, 9L, "Titre", StatutPost.PUBLIE);
        when(postRepository.findById(5L)).thenReturn(Optional.of(postAutre));

        assertThrows(UnauthorizedException.class, () ->
                postService.modifierPost(5L, new PostUpdateRequest("Nouveau", "Texte", null), null));

        assertThrows(ForbiddenException.class, () ->
                postService.modifierPost(5L, new PostUpdateRequest("Nouveau", "Texte", null), 7L));

        assertThrows(ForbiddenException.class, () ->
                postService.supprimerPost(5L, 7L, "TOURISTE"));

        when(commentaireRepository.findByIdPost(5L)).thenReturn(List.of());
        assertDoesNotThrow(() -> postService.supprimerPost(5L, 7L, "ADMIN"));
        verify(postRepository).delete(postAutre);
    }

    private static Post post(Long id, Long idAuteur, String titre, StatutPost statut) {
        Post p = new Post();
        p.setIdPost(id);
        p.setIdAuteur(idAuteur);
        p.setTitre(titre);
        p.setContenu("Contenu " + titre);
        p.setStatut(statut);
        p.setDateCreation(LocalDateTime.now());
        return p;
    }
}
