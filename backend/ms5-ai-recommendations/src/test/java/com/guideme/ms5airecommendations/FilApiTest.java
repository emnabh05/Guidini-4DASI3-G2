package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.client.ProduitClient;
import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.client.ProfilTouristeClient;
import feign.FeignException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-fil-test", "eureka.client.enabled=false", "ms5.kafka.enabled=false"})
@AutoConfigureMockMvc
class FilApiTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private ProduitClient produits;

    @MockitoBean
    private ProfilTouristeClient profils;

    @Test
    void leFilSuitLesInteretsPuisLesActions() throws Exception {
        when(profils.profil(anyLong())).thenThrow(mock(FeignException.class));
        when(produits.produitsPublies()).thenReturn(List.of(
                new ProduitDto(1L, "Bivouac dans le désert", null, "CIRCUIT", null, "Douz", null, null, null),
                new ProduitDto(2L, "Plongée à Tabarka", null, "ACTIVITE", null, "Tabarka", null, null, null)));

        mvc.perform(put("/api/touristes/5/interets").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"interets\":[\"DESERT\"]}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/touristes/5/fil"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.resultats[0].idProduit").value(1));

        mvc.perform(post("/api/touristes/5/interactions").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"COMMENTAIRE\",\"texte\":\"Superbe plage !\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$[0]").value("PLAGE"));
        mvc.perform(post("/api/touristes/5/interactions").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"JAIME\",\"idProduit\":2}"))
                .andExpect(status().isCreated());
        mvc.perform(post("/api/touristes/5/fil"))
                .andExpect(jsonPath("$.resultats[0].idProduit").value(2));

        mvc.perform(get("/api/recommandations").param("idTouriste", "5"))
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void refuseUneActionSansSujetOuUneLimiteHorsBornes() throws Exception {
        mvc.perform(post("/api/touristes/6/interactions").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"JAIME\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/touristes/6/fil").param("limite", "500"))
                .andExpect(status().isBadRequest());
    }
}
