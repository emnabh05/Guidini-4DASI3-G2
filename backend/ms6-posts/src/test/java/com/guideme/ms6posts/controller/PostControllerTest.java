package com.guideme.ms6posts.controller;

import com.guideme.ms6posts.dto.PostResponse;
import com.guideme.ms6posts.enums.PorteePosts;
import com.guideme.ms6posts.enums.StatutPost;
import com.guideme.ms6posts.exception.ForbiddenException;
import com.guideme.ms6posts.exception.GlobalExceptionHandler;
import com.guideme.ms6posts.service.CommentaireService;
import com.guideme.ms6posts.service.PostService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@ExtendWith(MockitoExtension.class)
class PostControllerTest {

    @Mock
    private PostService postService;

    @Mock
    private CommentaireService commentaireService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        PostController controller = new PostController(postService, commentaireService);
        mockMvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();
    }

    @Test
    void lister_transmetViewerIdEtPorteeEtRetourneAuteurEnrichi() throws Exception {
        PostResponse item = new PostResponse(
                1L, 7L, "Ben Ali", "Aziz", "Aziz Ben Ali", "TOURISTE", "AB",
                "Djerba", "Magnifique séjour", null,
                LocalDateTime.of(2026, 12, 10, 10, 0), null, StatutPost.PUBLIE, 2L);
        when(postService.getPosts(null, 3L, PorteePosts.AUTRES)).thenReturn(List.of(item));

        mockMvc.perform(get("/api/posts")
                        .param("portee", "AUTRES")
                        .header("X-User-Id", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].auteurNomComplet").value("Aziz Ben Ali"))
                .andExpect(jsonPath("$[0].auteurRole").value("TOURISTE"))
                .andExpect(jsonPath("$[0].auteurInitiales").value("AB"))
                .andExpect(jsonPath("$[0].nombreCommentaires").value(2));
    }

    @Test
    void modifier_renvoieForbiddenSiAutreAuteur() throws Exception {
        when(postService.modifierPost(eq(5L), any(), eq(3L)))
                .thenThrow(new ForbiddenException("Action réservée à l'auteur de cette publication."));

        mockMvc.perform(put("/api/posts/5")
                        .header("X-User-Id", "3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Test\",\"contenu\":\"Contenu\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.status").value(403));
    }
}

