package com.guidini.ms2.web.controller;

import com.guidini.ms2.client.Ms1Client;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import java.util.TreeSet;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** Swagger : codes de retour de chaque route, jeton Keycloak, plus aucun en-tete d'identite. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:documentation;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop", "eureka.client.enabled=false",
        "ms2.kafka.publication.enabled=false", "guidini.meteo.active=false"})
class DocumentationTest {
    @Autowired WebApplicationContext context;
    @MockitoBean Ms1Client ms1;
    private String texte;
    private JsonNode doc;

    @BeforeEach
    void lire() throws Exception {
        texte = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build()
                .perform(get("/v3/api-docs")).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
        doc = JsonMapper.builder().build().readTree(texte);
    }

    private JsonNode operation(String methode, String chemin) {
        return doc.path("paths").path(chemin).path(methode);
    }

    private void codes(String methode, String chemin, String... attendus) {
        Set<String> codes = new TreeSet<>(operation(methode, chemin).path("responses").propertyNames());
        assertThat(codes).as(methode + " " + chemin).containsExactly(attendus);
    }

    @Test
    void codesDeRetourDesRoutesPrincipales() {
        codes("get", "/api/produits", "200");
        codes("get", "/api/produits/{id}", "200", "400", "404");
        codes("get", "/api/produits/gestion", "200", "401", "403");
        codes("post", "/api/produits", "201", "400", "401", "403", "503");
        codes("put", "/api/produits/{id}", "200", "400", "401", "403", "404", "409", "503");
        codes("delete", "/api/produits/{id}", "204", "400", "401", "403", "404", "409", "503");
        codes("patch", "/api/produits/{id}/archiver", "200", "400", "401", "403", "404", "503");
        codes("post", "/api/offresTouristiques", "201", "400", "401", "403", "404", "503");
        codes("delete", "/api/offresTouristiques/{id}/produits/{idProduit}",
                "200", "400", "401", "403", "404", "409", "503");
        codes("post", "/api/produits/{idProduit}/etapes", "201", "400", "401", "403", "404", "409", "503");
        codes("post", "/api/images", "201", "400", "401", "403", "503");
    }

    @Test
    void jetonKeycloakSansEnTetesIdentite() {
        assertThat(texte).doesNotContain("X-User-").doesNotContain("/api/auth/connexion");
        JsonNode schema = doc.path("components").path("securitySchemes").path("keycloak");
        assertThat(schema.path("scheme").asString()).isEqualTo("bearer");
        assertThat(doc.path("components").path("schemas").has("Erreur")).isTrue();
        // cadenas sur la gestion seulement, pas sur le catalogue public
        assertThat(doc.has("security")).isFalse();
        assertThat(operation("get", "/api/produits").has("security")).isFalse();
        assertThat(operation("post", "/api/produits").path("security").path(0).has("keycloak")).isTrue();
    }
}
