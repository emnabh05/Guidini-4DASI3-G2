package com.guideme.ms5airecommendations;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Un faux serveur tient le role de MS1 et MS2 pour observer les en-tetes reellement envoyes. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:ms5-jeton-test", "eureka.client.enabled=false", "ms5.kafka.enabled=false"})
@AutoConfigureMockMvc
class TransmissionJetonTest {

    private static final Map<String, String> JETONS_RECUS = new ConcurrentHashMap<>();
    private static HttpServer serveur;

    @Autowired
    private MockMvc mvc;

    @DynamicPropertySource
    static void adresses(DynamicPropertyRegistry registre) throws IOException {
        serveur = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        serveur.createContext("/api/", echange -> {
            String chemin = echange.getRequestURI().getPath();
            String jeton = echange.getRequestHeaders().getFirst(HttpHeaders.AUTHORIZATION);
            JETONS_RECUS.put(chemin, String.valueOf(jeton));
            byte[] corps = (chemin.endsWith("profil-touriste") ? "{\"preferences\":\"désert\"}" : "[]")
                    .getBytes(StandardCharsets.UTF_8);
            echange.getResponseHeaders().add("Content-Type", "application/json");
            echange.sendResponseHeaders(200, corps.length);
            echange.getResponseBody().write(corps);
            echange.close();
        });
        serveur.start();
        String url = "http://localhost:" + serveur.getAddress().getPort();
        registre.add("services.ms1.url", () -> url);
        registre.add("services.ms2.url", () -> url);
    }

    @AfterAll
    static void arreter() {
        serveur.stop(0);
    }

    @Test
    void leJetonEstTransmisAMs1Seulement() throws Exception {
        mvc.perform(post("/api/touristes/3/fil").header(HttpHeaders.AUTHORIZATION, "Bearer jeton-test"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.preferences").value("DESERT"));

        assertEquals("Bearer jeton-test", JETONS_RECUS.get("/api/utilisateurs/3/profil-touriste"));
        assertEquals("null", JETONS_RECUS.get("/api/produits"));
    }

    @Test
    void swaggerProposeLeToken() throws Exception {
        mvc.perform(get("/v3/api-docs"))
                .andExpect(jsonPath("$.components.securitySchemes.jwt.scheme").value("bearer"));
    }
}
