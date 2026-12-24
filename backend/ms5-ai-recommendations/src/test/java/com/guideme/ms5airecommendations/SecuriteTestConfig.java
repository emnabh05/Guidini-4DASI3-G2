package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.config.ComptesActifsFilter;
import com.guideme.ms5airecommendations.config.KeycloakSecurity;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.boot.webmvc.test.autoconfigure.MockMvcBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

/**
 * Jetons de test : "jeton-test" = ADMIN (id 1), "jeton-touriste-N" = TOURISTE id N, "jeton-prestataire-N" = PRESTATAIRE.
 * Tout autre jeton est refuse. Les requetes MockMvc portent par defaut "jeton-test" ; un test peut fournir le sien.
 * Le vrai decodeur (RS256/JWKS, issuer, audience) est couvert par les tests de MS1/Gateway/MS3/MS4.
 */
@Configuration
class SecuriteTestConfig {

    @Bean @Primary
    JwtDecoder decodeurDeTest() {
        return token -> {
            String role; long id;
            if (token.equals("jeton-test")) { role = "ADMIN"; id = 1; }
            else if (token.matches("jeton-touriste-\\d+")) { role = "TOURISTE"; id = Long.parseLong(token.substring("jeton-touriste-".length())); }
            else if (token.matches("jeton-prestataire-\\d+")) { role = "PRESTATAIRE"; id = Long.parseLong(token.substring("jeton-prestataire-".length())); }
            else throw new BadJwtException("jeton de test inconnu");
            return new Jwt(token, Instant.now(), Instant.now().plusSeconds(300), Map.of("alg", "RS256"),
                    Map.of("sub", "kc-" + id, "guidini_id", id, "realm_access", Map.of("roles", List.of(role))));
        };
    }

    @Bean @Primary
    ComptesActifsFilter.Annuaire annuaireDeTest() {
        return () -> new ComptesActifsFilter.Compte(KeycloakSecurity.idMetier(), "ADMIN", "ACTIF");
    }

    @Bean
    MockMvcBuilderCustomizer jetonParDefaut() {
        return builder -> builder.defaultRequest(get("/").header("Authorization", "Bearer jeton-test"));
    }
}
