package com.guideme.gateway;

import static org.assertj.core.api.Assertions.assertThat;

import com.guideme.gateway.config.SecurityConfig;
import com.sun.net.httpserver.HttpServer;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.security.oauth2.jwt.NimbusReactiveJwtDecoder;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

/**
 * La Gateway est testee avec de vrais JWT RS256 et un faux service aval qui renvoie les en-tetes recus :
 * on verifie a la fois les codes 401/403 et ce qui est effectivement transmis aux microservices.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.MOCK)
@org.springframework.test.context.ActiveProfiles("test")
class SecuriteGatewayTest {

    static final JetonsKeycloak KC = new JetonsKeycloak();
    static final AtomicReference<String> dernierAppel = new AtomicReference<>();
    static final HttpServer AVAL = demarrerAval();

    private static HttpServer demarrerAval() {
        try {
            HttpServer s = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
            s.createContext("/", ex -> {
                StringBuilder sb = new StringBuilder(ex.getRequestMethod() + " " + ex.getRequestURI().getPath());
                ex.getRequestHeaders().forEach((k, v) -> sb.append('\n').append(k.toLowerCase()).append('=').append(String.join(",", v)));
                dernierAppel.set(sb.toString());
                byte[] corps = "{}".getBytes(StandardCharsets.UTF_8);
                ex.getResponseHeaders().add("Content-Type", "application/json");
                ex.sendResponseHeaders(200, corps.length);
                ex.getResponseBody().write(corps);
                ex.close();
            });
            s.start();
            return s;
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    @AfterAll
    static void arreter() {
        AVAL.stop(0);
    }

    @DynamicPropertySource
    static void routes(DynamicPropertyRegistry r) {
        String aval = "http://127.0.0.1:" + AVAL.getAddress().getPort();
        // les routes lb:// restent inchangees : la decouverte statique renvoie chaque service vers le faux aval
        for (String service : List.of("ms1-users", "ms2-produit-offre-touristique", "ms3-reservations-payments",
                "ms4-missions-offers", "ms5-ai-recommendations", "ms6-posts", "ms7-complaints-notifications")) {
            r.add("spring.cloud.discovery.client.simple.instances." + service + "[0].uri", () -> aval);
        }
    }

    @TestConfiguration
    static class Cles {
        @Bean
        @Primary
        ReactiveJwtDecoder decodeurDeTest() {
            NimbusReactiveJwtDecoder d = NimbusReactiveJwtDecoder.withPublicKey(KC.publique).build();
            d.setJwtValidator(SecurityConfig.validateurs(JetonsKeycloak.ISSUER, "guidini-api"));
            return d;
        }
    }

    @Autowired org.springframework.context.ApplicationContext contexte;
    WebTestClient web;

    @org.junit.jupiter.api.BeforeEach
    void client() {
        web = WebTestClient.bindToApplicationContext(contexte).build();
    }

    private String bearer(String sub, Long id, String... roles) {
        return "Bearer " + KC.jeton(sub, id, List.of(roles));
    }

    // ---- routes publiques ----

    @Test
    void cataloguePublic_sansJeton_200() {
        for (String uri : List.of("/api/produits", "/api/produits/3", "/api/produits/recherche?q=x", "/api/offresTouristiques",
                "/api/offresTouristiques/2", "/api/etapes/1", "/images/a.jpg", "/api/professionnels", "/api/posts", "/api/posts/1",
                "/api/commentaires/1")) {
            web.get().uri(uri).exchange().expectStatus().isOk();
        }
    }

    @Test
    void inscriptionPublique_sansJeton() {
        web.post().uri("/api/utilisateurs").bodyValue("{}").header("Content-Type", "application/json")
                .exchange().expectStatus().isOk();
    }

    @Test
    void documentationDeChaqueService_sansJeton_transmiseSansPrefixe() {
        for (int ms = 1; ms <= 7; ms++) {
            web.get().uri("/ms" + ms + "/v3/api-docs").exchange().expectStatus().isOk();
            assertThat(dernierAppel.getAndSet("")).startsWith("GET /v3/api-docs\n");
            web.get().uri("/v3/api-docs/swagger-config").exchange().expectStatus().isOk()
                    .expectBody().jsonPath("$.urls[?(@.url == '/ms" + ms + "/v3/api-docs')]").isNotEmpty();
        }
    }

    // ---- routes protegees ----

    @Test
    void routesProtegees_sansJeton_401() {
        for (String uri : List.of("/api/utilisateurs/me", "/api/utilisateurs/5", "/api/utilisateurs/5/prestataire",
                "/api/reservations", "/api/paiements/1", "/api/missions", "/api/invitations", "/api/offres",
                "/api/touristes/1/fil", "/api/recommandations", "/api/notifications", "/api/reclamations",
                "/api/conflits", "/api/documents/mes-documents?idUtilisateur=1", "/api/produits/mes-publications",
                "/api/produits/gestion", "/api/admin/documents", "/actuator/env", "/api/utilisateurs")) {
            web.get().uri(uri).exchange().expectStatus().isUnauthorized();
        }
        web.post().uri("/api/posts").bodyValue("{}").header("Content-Type", "application/json").exchange().expectStatus().isUnauthorized();
        web.post().uri("/api/produits").bodyValue("{}").header("Content-Type", "application/json").exchange().expectStatus().isUnauthorized();
    }

    @Test
    void jetonInvalide_expire_mauvaiseAudience_mauvaisIssuer_autreCle_401_memeSurUneRoutePublique() {
        JetonsKeycloak autre = new JetonsKeycloak();
        List<String> mauvais = List.of(
                "n.importe.quoi",
                KC.jeton("kc-1", 1L, List.of("ADMIN"), JetonsKeycloak.ISSUER, List.of("guidini-api"), Instant.now().minusSeconds(120), KC.privee),
                KC.jeton("kc-1", 1L, List.of("ADMIN"), JetonsKeycloak.ISSUER, List.of("account"), Instant.now().plusSeconds(300), KC.privee),
                KC.jeton("kc-1", 1L, List.of("ADMIN"), "http://evil/realms/Guidini", List.of("guidini-api"), Instant.now().plusSeconds(300), KC.privee),
                autre.jeton("kc-1", 1L, List.of("ADMIN")));
        for (String t : mauvais) {
            web.get().uri("/api/reservations").header("Authorization", "Bearer " + t).exchange().expectStatus().isUnauthorized();
            web.get().uri("/api/produits").header("Authorization", "Bearer " + t).exchange().expectStatus().isUnauthorized();
        }
    }

    // ---- roles ----

    @Test
    void roleInsuffisant_403() {
        String touriste = bearer("kc-1", 1L, "TOURISTE");
        for (String uri : List.of("/api/admin/documents", "/api/produits/gestion", "/api/produits/demandes-publication", "/actuator/env",
                "/api/utilisateurs")) {
            web.get().uri(uri).header("Authorization", touriste).exchange().expectStatus().isForbidden();
        }
        web.post().uri("/api/produits/3/accepter").header("Authorization", touriste).exchange().expectStatus().isForbidden();
        web.delete().uri("/api/utilisateurs/5").header("Authorization", touriste).exchange().expectStatus().isForbidden();
        web.post().uri("/api/produits").header("Authorization", touriste).bodyValue("{}")
                .header("Content-Type", "application/json").exchange().expectStatus().isForbidden();
        web.get().uri("/api/produits/mes-publications").header("Authorization", touriste).exchange().expectStatus().isForbidden();
        // le prestataire n'est pas administrateur
        web.get().uri("/api/admin/documents").header("Authorization", bearer("kc-2", 2L, "PRESTATAIRE")).exchange().expectStatus().isForbidden();
    }

    @Test
    void rolesTechniquesKeycloak_nedonnentAucunDroit() {
        web.get().uri("/api/admin/documents").header("Authorization", bearer("kc-1", 1L, "offline_access", "uma_authorization", "default-roles-guidini"))
                .exchange().expectStatus().isForbidden();
    }

    @Test
    void rolesAutorises_200() {
        web.get().uri("/api/admin/documents").header("Authorization", bearer("kc-9", 9L, "ADMIN")).exchange().expectStatus().isOk();
        web.get().uri("/api/produits/mes-publications").header("Authorization", bearer("kc-2", 2L, "PRESTATAIRE")).exchange().expectStatus().isOk();
        web.get().uri("/api/reservations").header("Authorization", bearer("kc-1", 1L, "TOURISTE")).exchange().expectStatus().isOk();
        web.get().uri("/api/utilisateurs/me").header("Authorization", bearer("kc-4", 4L, "GUIDE")).exchange().expectStatus().isOk();
    }

    // ---- ce que les microservices recoivent ----

    @Test
    void enTetesDIdentiteFalsifies_sontSupprimes_sansJeton() {
        web.get().uri("/api/produits").header("X-User-Id", "1").header("X-User-Role", "ADMIN").header("X-Gateway-Secret", "devine")
                .exchange().expectStatus().isOk();
        String recu = dernierAppel.get();
        assertThat(recu).doesNotContain("x-user-id=1").doesNotContain("x-user-role=ADMIN").doesNotContain("devine");
        assertThat(recu).doesNotContain("x-user-id=").doesNotContain("x-user-role=");
        assertThat(recu).contains("x-gateway-secret=secret-interne-de-test");
    }

    @Test
    void enTetesDIdentiteFalsifies_sontRemplaces_parceuxDuJeton() {
        web.get().uri("/api/reservations").header("Authorization", bearer("kc-5", 5L, "TOURISTE"))
                .header("X-User-Id", "999").header("X-User-Role", "ADMIN").exchange().expectStatus().isOk();
        String recu = dernierAppel.get();
        assertThat(recu).contains("x-user-id=5").contains("x-user-role=TOURISTE");
        assertThat(recu).doesNotContain("999").doesNotContain("x-user-role=ADMIN");
        assertThat(recu).as("le JWT original est transmis aux microservices").contains("authorization=Bearer ey");
    }

    @Test
    void jetonSansGuidiniId_aucunXUserId() {
        web.get().uri("/api/reservations").header("Authorization", bearer("kc-6", null, "TOURISTE"))
                .header("X-User-Id", "1").exchange().expectStatus().isOk();
        assertThat(dernierAppel.get()).doesNotContain("x-user-id=");
    }

    @Test
    void plusieursRoles_leRolePrioritaireEstTransmis() {
        web.get().uri("/api/reservations").header("Authorization", bearer("kc-7", 7L, "TOURISTE", "ADMIN")).exchange().expectStatus().isOk();
        assertThat(dernierAppel.get()).contains("x-user-role=ADMIN");
    }
}
