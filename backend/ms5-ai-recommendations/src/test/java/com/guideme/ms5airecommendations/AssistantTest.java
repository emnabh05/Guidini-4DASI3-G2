package com.guideme.ms5airecommendations;

import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.List;

import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.guideme.ms5airecommendations.client.ProduitClient;
import com.guideme.ms5airecommendations.client.ProduitDto;
import com.sun.net.httpserver.HttpServer;

import tools.jackson.databind.json.JsonMapper;

/** Faux serveur Ollama : on controle ce que "l'IA" repond. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-assistant", "eureka.client.enabled=false",
        "ms5.kafka.enabled=false"})
@AutoConfigureMockMvc
class AssistantTest {

    private static final HttpServer OLLAMA = demarrer();
    private static volatile int statutIa;
    private static volatile String contenuIa;

    @Autowired MockMvc mvc;
    @MockitoBean ProduitClient produits;

    private static HttpServer demarrer() {
        try {
            HttpServer serveur = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
            serveur.createContext("/api/chat", echange -> {
                echange.getRequestBody().readAllBytes();
                byte[] corps = JsonMapper.builder().build()
                        .writeValueAsString(java.util.Map.of("message", java.util.Map.of("content", contenuIa)))
                        .getBytes(StandardCharsets.UTF_8);
                echange.getResponseHeaders().add("Content-Type", "application/json");
                echange.sendResponseHeaders(statutIa, corps.length);
                echange.getResponseBody().write(corps);
                echange.close();
            });
            serveur.start();
            return serveur;
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @DynamicPropertySource
    static void adresseIa(DynamicPropertyRegistry proprietes) {
        proprietes.add("ms5.ia.url", () -> "http://localhost:" + OLLAMA.getAddress().getPort());
    }

    @AfterAll
    static void arreter() {
        OLLAMA.stop(0);
    }

    @BeforeEach
    void catalogue() {
        statutIa = 200;
        when(produits.produitsPublies()).thenReturn(List.of(
                produit(1L, "Balade en chameau", "desert", "Douz", "60"),
                produit(2L, "Plongee a Tabarka", "plongee mer", "Tabarka", "150")));
    }

    private static ProduitDto produit(Long id, String titre, String description, String ville, String prix) {
        return new ProduitDto(id, titre, description, "ACTIVITE", null, ville, new BigDecimal(prix), null, false);
    }

    private ResultActions demander(String message) throws Exception {
        return mvc.perform(post("/api/recommandations/assistant").contentType("application/json")
                .content("{\"idTouriste\":1,\"message\":\"" + message + "\"}"));
    }

    @Test
    void laReponseDeLIaEstLimiteeAuCatalogue() throws Exception {
        contenuIa = "{\"reponse\":\"Essayez le desert.\",\"propositions\":["
                + "{\"idProduit\":99,\"raison\":\"invente\"},{\"idProduit\":1,\"raison\":\"desert\"}]}";
        demander("une sortie dans le desert").andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("IA"))
                .andExpect(jsonPath("$.propositions.length()").value(1))
                .andExpect(jsonPath("$.propositions[0].titre").value("Balade en chameau"));
    }

    @Test
    void leBudgetEcritEstRespecteMemeSiLIaLIgnore() throws Exception {
        contenuIa = "{\"reponse\":\"ok\",\"propositions\":[{\"idProduit\":2,\"raison\":\"mer\"},"
                + "{\"idProduit\":1,\"raison\":\"prix\"}]}";
        demander("moins de 100 DT").andExpect(jsonPath("$.propositions.length()").value(1))
                .andExpect(jsonPath("$.propositions[0].idProduit").value(1));
    }

    @Test
    void secoursQuandLIaEstEnPanneOuRepondNImporteQuoi() throws Exception {
        statutIa = 500;
        contenuIa = "erreur";
        demander("je veux faire de la plongee").andExpect(status().isOk())
                .andExpect(jsonPath("$.source").value("SECOURS"))
                .andExpect(jsonPath("$.propositions[0].idProduit").value(2));
        statutIa = 200;
        contenuIa = "ceci n'est pas du JSON";
        demander("je veux faire de la plongee").andExpect(jsonPath("$.source").value("SECOURS"));
    }
}
