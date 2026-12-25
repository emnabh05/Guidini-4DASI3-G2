package com.guideme.ms5airecommendations;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import com.guideme.ms5airecommendations.client.ProduitClient;
import com.guideme.ms5airecommendations.client.ProduitDto;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-promo", "eureka.client.enabled=false",
        "ms5.kafka.enabled=false"})
@AutoConfigureMockMvc
class PromotionTest {

    @Autowired MockMvc mvc;
    @MockitoBean ProduitClient produits;

    private static ProduitDto plongee(long id, String titre) {
        return new ProduitDto(id, titre, "plongee en mer", "ACTIVITE", null, "Tabarka", new BigDecimal("100"),
                null, false);
    }

    private static String promo(long idProduit) {
        return "{\"idProduit\":%d,\"pourcentage\":20,\"dateDebut\":\"%s\",\"dateFin\":\"%s\"}"
                .formatted(idProduit, LocalDate.now(), LocalDate.now().plusDays(5));
    }

    @Test
    void laPromoRemonteLeProduitDansLeFil() throws Exception {
        when(produits.produit(2L)).thenReturn(plongee(2L, "Plongee B"));
        when(produits.produitsPublies()).thenReturn(List.of(plongee(1L, "Plongee A"), plongee(2L, "Plongee B")));

        mvc.perform(post("/api/promotions").header("Authorization", "Bearer jeton-touriste-7")
                .contentType("application/json").content(promo(2))).andExpect(status().isForbidden());
        mvc.perform(post("/api/promotions").contentType("application/json").content(promo(2)))
                .andExpect(status().isCreated());

        mvc.perform(put("/api/touristes/7/interets").contentType("application/json")
                .content("{\"interets\":[\"PLAGE\"]}")).andExpect(status().isOk());
        mvc.perform(post("/api/touristes/7/fil")).andExpect(status().isCreated())
                .andExpect(jsonPath("$.resultats[0].idProduit").value(2))
                .andExpect(jsonPath("$.resultats[0].raisons").value(org.hamcrest.Matchers.containsString("Promo -20 %")));
    }
}
