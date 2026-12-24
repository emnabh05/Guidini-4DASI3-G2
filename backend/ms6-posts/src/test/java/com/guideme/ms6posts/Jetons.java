package com.guideme.ms6posts;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.core.context.SecurityContextImpl;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;

/** Jetons Keycloak simules pour les tests : claim guidini_id + realm role (ROLE_*). */
public final class Jetons {
    private Jetons() {}

    /** MockMvc avec chaine Spring Security (webAppContextSetup + springSecurity()). */
    public static RequestPostProcessor avecSecurite(long id, String role) {
        return jwt().jwt(j -> j.subject("kc-" + id).claim("guidini_id", id))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role));
    }

    /** MockMvc autonome (standaloneSetup, sans filtres) : pose directement le contexte de securite ; a nettoyer en @AfterEach. */
    public static RequestPostProcessor autonome(long id, String role) {
        return request -> {
            Jwt jwt = new Jwt("t", Instant.now(), Instant.now().plusSeconds(60), Map.of("alg", "RS256"),
                    Map.of("sub", "kc-" + id, "guidini_id", id));
            SecurityContextHolder.setContext(new SecurityContextImpl(
                    new JwtAuthenticationToken(jwt, List.of(new SimpleGrantedAuthority("ROLE_" + role)))));
            return request;
        };
    }
}
