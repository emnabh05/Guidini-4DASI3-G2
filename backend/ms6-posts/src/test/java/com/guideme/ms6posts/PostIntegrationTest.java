package com.guideme.ms6posts;

import com.guideme.ms6posts.client.Ms1UsersClient;
import com.guideme.ms6posts.repository.CommentaireRepository;
import com.guideme.ms6posts.repository.PostRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class PostIntegrationTest {

    @Autowired
    private WebApplicationContext context;

    @Autowired
    private PostRepository postRepository;

    @Autowired
    private CommentaireRepository commentaireRepository;

    @Autowired
    private JsonMapper mapper;

    @MockitoBean
    private Ms1UsersClient ms1UsersClient;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp() {
        commentaireRepository.deleteAll();
        postRepository.deleteAll();
        mockMvc = MockMvcBuilders.webAppContextSetup(context)
                .apply(org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity()).build();

        when(ms1UsersClient.moi()).thenAnswer(i -> new com.guideme.ms6posts.config.ComptesActifsFilter.Compte(
                com.guideme.ms6posts.config.KeycloakSecurity.idMetier(), "TOURISTE", "ACTIF"));
        when(ms1UsersClient.consulterUtilisateur(1L))
                .thenReturn(new Ms1UsersClient.UtilisateurDto(1L, "Ben Ali", "Aziz", "TOURISTE", "ACTIF"));
        when(ms1UsersClient.consulterUtilisateur(2L))
                .thenReturn(new Ms1UsersClient.UtilisateurDto(2L, "Trabelsi", "Sarra", "GUIDE", "ACTIF"));
    }

    @Test
    void fluxComplet_publicationVisibiliteCommentairesEtSecurite() throws Exception {
        // 1. User 1 publie un post public et un brouillon
        MvcResult pubRes = mockMvc.perform(post("/api/posts")
                        .with(Jetons.avecSecurite(1, "TOURISTE"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Sidi Bou Saïd\",\"contenu\":\"Café des Nattes\",\"statut\":\"PUBLIE\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.auteurNomComplet").value("Aziz Ben Ali"))
                .andExpect(jsonPath("$.auteurRole").value("TOURISTE"))
                .andReturn();
        long postPublieId = mapper.readTree(pubRes.getResponse().getContentAsString()).get("idPost").asLong();

        mockMvc.perform(post("/api/posts")
                        .with(Jetons.avecSecurite(1, "TOURISTE"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Brouillon privé\",\"contenu\":\"À finir\",\"statut\":\"BROUILLON\"}"))
                .andExpect(status().isCreated());

        // 2. User 2 voit le post publié de User 1 (avec son nom), mais pas le brouillon
        mockMvc.perform(get("/api/posts").with(Jetons.avecSecurite(2, "TOURISTE")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].titre").value("Sidi Bou Saïd"));

        // 3. User 2 ne peut pas modifier le post de User 1 (403)
        mockMvc.perform(put("/api/posts/" + postPublieId)
                        .with(Jetons.avecSecurite(2, "TOURISTE"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Hack\",\"contenu\":\"Refusé\"}"))
                .andExpect(status().isForbidden());

        // 4. User 2 commente le post de User 1 -> compteur de commentaires incrémenté
        MvcResult comRes = mockMvc.perform(post("/api/posts/" + postPublieId + "/commentaires")
                        .with(Jetons.avecSecurite(2, "TOURISTE"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"contenu\":\"Superbe endroit !\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.auteurNomComplet").value("Sarra Trabelsi"))
                .andExpect(jsonPath("$.auteurRole").value("GUIDE"))
                .andReturn();
        JsonNode comJson = mapper.readTree(comRes.getResponse().getContentAsString());

        mockMvc.perform(get("/api/posts/" + postPublieId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.nombreCommentaires").value(1));

        // 5. User 1 ne peut pas supprimer le commentaire de User 2 (403), mais ADMIN peut (204)
        mockMvc.perform(delete("/api/commentaires/" + comJson.get("idCommentaire").asLong())
                        .with(Jetons.avecSecurite(1, "TOURISTE")))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/commentaires/" + comJson.get("idCommentaire").asLong())
                        .with(Jetons.avecSecurite(99, "ADMIN")))
                .andExpect(status().isNoContent());
    }
}
