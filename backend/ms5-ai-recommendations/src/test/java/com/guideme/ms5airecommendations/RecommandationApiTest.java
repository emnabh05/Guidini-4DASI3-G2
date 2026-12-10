package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.client.ProduitClient;
import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.client.ProfilTouristeClient;
import com.guideme.ms5airecommendations.client.ProfilTouristeDto;
import feign.FeignException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;

import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-test", "eureka.client.enabled=false", "ms5.kafka.enabled=false"})
@AutoConfigureMockMvc
class RecommandationApiTest {

    @Autowired
    private MockMvc mvc;

    @MockitoBean
    private ProduitClient produits;

    @MockitoBean
    private ProfilTouristeClient profils;

    @Test
    void genereAvecLesPreferencesDuProfilPuisGardeLHistorique() throws Exception {
        when(profils.profil(7L)).thenReturn(new ProfilTouristeDto("désert", "Français"));
        when(produits.produitsPublies()).thenReturn(List.of(new ProduitDto(1L, "Bivouac dans le désert", null,
                "CIRCUIT", null, "Douz", new BigDecimal("250"), "Français", false)));

        mvc.perform(post("/api/recommandations").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idTouriste\":7}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.preferences").value("désert"))
                .andExpect(jsonPath("$.resultats[0].idProduit").value(1))
                .andExpect(jsonPath("$.resultats[0].score").value(100));

        mvc.perform(get("/api/recommandations").param("idTouriste", "7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].resultats[0].titre").value("Bivouac dans le désert"));
    }

    @Test
    void repond503QuandMs2EstIndisponible() throws Exception {
        when(profils.profil(8L)).thenThrow(mock(FeignException.class));
        when(produits.produitsPublies()).thenThrow(mock(FeignException.class));

        mvc.perform(post("/api/recommandations").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"idTouriste\":8}"))
                .andExpect(status().isServiceUnavailable());
    }

    @Test
    void refuseUneDemandeInvalideEtSignaleUneRecommandationAbsente() throws Exception {
        mvc.perform(post("/api/recommandations").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"limite\":50}"))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/recommandations/999")).andExpect(status().isNotFound());
    }
}
