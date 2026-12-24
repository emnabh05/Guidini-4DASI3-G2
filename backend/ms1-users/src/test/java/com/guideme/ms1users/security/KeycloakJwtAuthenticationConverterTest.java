package com.guideme.ms1users.security;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;

class KeycloakJwtAuthenticationConverterTest {

    private static Jwt jwt(Map<String, Object> claims) {
        Jwt.Builder b = Jwt.withTokenValue("t").header("alg", "RS256").subject("kc-1")
                .issuedAt(Instant.now()).expiresAt(Instant.now().plusSeconds(60));
        claims.forEach(b::claim);
        return b.build();
    }

    private static List<String> autorites(Jwt jwt) {
        return new KeycloakJwtAuthenticationConverter().convert(jwt).getAuthorities().stream()
                .map(GrantedAuthority::getAuthority).sorted().toList();
    }

    @Test
    void realmRoles_deviennentROLE_etLesRolesTechniquesSontIgnores() {
        assertThat(autorites(jwt(Map.of("realm_access", Map.of("roles",
                List.of("PRESTATAIRE", "offline_access", "uma_authorization", "default-roles-guidini", "ADMIN"))))))
                .containsExactly("ROLE_ADMIN", "ROLE_PRESTATAIRE");
    }

    @Test
    void sansRealmAccess_ouFormatInattendu_aucuneAutorite() {
        assertThat(autorites(jwt(Map.of()))).isEmpty();
        assertThat(autorites(jwt(Map.of("realm_access", "pas-un-objet")))).isEmpty();
        assertThat(autorites(jwt(Map.of("realm_access", Map.of("roles", "ADMIN"))))).isEmpty();
    }

    @Test
    void unRoleCasseDifferente_nEstPasAccepte() {
        assertThat(autorites(jwt(Map.of("realm_access", Map.of("roles", List.of("admin", "Admin")))))).isEmpty();
    }
}
