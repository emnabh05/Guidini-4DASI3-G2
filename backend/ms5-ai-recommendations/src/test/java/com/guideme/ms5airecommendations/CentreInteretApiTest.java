package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.client.ProduitClient;
import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.client.ProfilTouristeClient;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.util.List;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-crud-test", "eureka.client.enabled=false", "ms5.kafka.enabled=false"})
@AutoConfigureMockMvc
class CentreInteretApiTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private ProduitClient produits;

    @MockitoBean
    private ProfilTouristeClient profils;

    @Test
    void creeConsulteModifiePuisSupprimeUnCentreDInteret() throws Exception {
        when(produits.produitsPublies()).thenReturn(List.of(
                new ProduitDto(1L, "Terrain de golf", null, "ACTIVITE", null, "Hammamet", null, null, null)));

        String adresse = mvc.perform(post("/api/centres-interet").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"SPORT\",\"libelle\":\"Sport\",\"motsCles\":[\"tennis\"]}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getHeader("Location");

        mvc.perform(get("/api/centres-interet")).andExpect(jsonPath("$.length()").value(8));

        mvc.perform(put(adresse).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"libelle\":\"Sport et golf\",\"motsCles\":[\"golf\"]}"))
                .andExpect(status().isOk());
        mvc.perform(get(adresse))
                .andExpect(jsonPath("$.code").value("SPORT"))
                .andExpect(jsonPath("$.libelle").value("Sport et golf"))
                .andExpect(jsonPath("$.motsCles[0]").value("golf"));

        // Le nouveau mot-cle est pris en compte par le fil.
        mvc.perform(put("/api/touristes/4/interets").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"interets\":[\"SPORT\"]}"))
                .andExpect(status().isOk());
        mvc.perform(post("/api/touristes/4/interactions").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"type\":\"JAIME\",\"idProduit\":1}"))
                .andExpect(jsonPath("$[0]").value("SPORT"));
        mvc.perform(post("/api/touristes/4/fil"))
                .andExpect(jsonPath("$.resultats[0].score").value(100));

        mvc.perform(delete(adresse)).andExpect(status().isNoContent());
        mvc.perform(get(adresse)).andExpect(status().isNotFound());
        mvc.perform(get("/api/touristes/4/interets"))
                .andExpect(jsonPath("$.interetsChoisis").isEmpty())
                .andExpect(jsonPath("$.scores").isEmpty());
    }

    @Test
    void refuseUnDoublonUneDemandeInvalideEtUnCodeInconnu() throws Exception {
        mvc.perform(post("/api/centres-interet").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"DESERT\",\"libelle\":\"Désert\",\"motsCles\":[\"dune\"]}"))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/centres-interet").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"x\",\"libelle\":\"\",\"motsCles\":[]}"))
                .andExpect(status().isBadRequest());
        mvc.perform(put("/api/touristes/4/interets").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"interets\":[\"INCONNU\"]}"))
                .andExpect(status().isBadRequest());
    }
}
