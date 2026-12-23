package com.guideme.ms5airecommendations;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-securite", "eureka.client.enabled=false", "ms5.kafka.enabled=false"})
@AutoConfigureMockMvc
class SecuriteMs5Test {
    @Autowired MockMvc mvc;

    private static String bearer(String jeton) { return "Bearer " + jeton; }

    @Test void sansJetonOuJetonInvalideRefuse() throws Exception {
        mvc.perform(get("/api/touristes/7/interets").header("Authorization", "")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/touristes/7/interets").header("Authorization", bearer("n-importe-quoi")))
                .andExpect(status().isUnauthorized());
    }

    @Test void touristeNAccedeQuASesDonnees() throws Exception {
        mvc.perform(get("/api/touristes/8/interets").header("Authorization", bearer("jeton-touriste-7")))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/touristes/8/interets").header("Authorization", bearer("jeton-touriste-7"))
                .contentType("application/json").content("{\"interets\":[]}")).andExpect(status().isForbidden());
        mvc.perform(post("/api/touristes/8/fil").header("Authorization", bearer("jeton-touriste-7")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/touristes/8/notifications/stream").header("Authorization", bearer("jeton-touriste-7")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/recommandations?idTouriste=8").header("Authorization", bearer("jeton-touriste-7")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/touristes/7/interets").header("Authorization", bearer("jeton-touriste-7")))
                .andExpect(status().isOk());
    }

    @Test void recommandationInexistanteOuDAutruiRefusee() throws Exception {
        mvc.perform(delete("/api/recommandations/999").header("Authorization", bearer("jeton-touriste-7")))
                .andExpect(status().isForbidden());
    }

    @Test void prestataireNAAucunAccesTouristeNiAdministration() throws Exception {
        mvc.perform(get("/api/touristes/7/interets").header("Authorization", bearer("jeton-prestataire-7")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/centres-interet").header("Authorization", bearer("jeton-touriste-7"))
                .contentType("application/json").content("{}")).andExpect(status().isForbidden());
        mvc.perform(post("/api/touristes/offres-publiees").header("Authorization", bearer("jeton-touriste-7"))
                .contentType("application/json").content("{}")).andExpect(status().isForbidden());
    }

    @Test void lectureDesCentresDInteretOuverteAuxComptesConnectes() throws Exception {
        mvc.perform(get("/api/centres-interet").header("Authorization", bearer("jeton-touriste-7"))).andExpect(status().isOk());
    }
}
