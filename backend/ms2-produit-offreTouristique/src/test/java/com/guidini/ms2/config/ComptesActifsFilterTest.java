package com.guidini.ms2.config;

import com.guidini.ms2.client.UtilisateurMs1;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import static org.junit.jupiter.api.Assertions.assertEquals;

class ComptesActifsFilterTest {

    private final AtomicInteger appels = new AtomicInteger();

    @AfterEach
    void nettoyer() {
        SecurityContextHolder.clearContext();
    }

    private int executer(ComptesActifsFilter filtre, String methode) throws Exception {
        Jwt jwt = Jwt.withTokenValue("t").header("alg", "RS256").subject("kc-1").claim("guidini_id", 1L).build();
        SecurityContextHolder.getContext().setAuthentication(new JwtAuthenticationToken(jwt));
        MockHttpServletResponse reponse = new MockHttpServletResponse();
        filtre.doFilter(new MockHttpServletRequest(methode, "/api/produits/1"), reponse, new MockFilterChain());
        return reponse.getStatus();
    }

    private ComptesActifsFilter filtre(Duration ttl) {
        return new ComptesActifsFilter(() -> {
            appels.incrementAndGet();
            return new UtilisateurMs1(1L, "PRESTATAIRE", "ACTIF");
        }, ttl);
    }

    @Test
    void statutGardeEnMemoirePendantLeTtl() throws Exception {
        ComptesActifsFilter filtre = filtre(Duration.ofMinutes(1));
        assertEquals(200, executer(filtre, "PUT"));
        assertEquals(200, executer(filtre, "DELETE"));
        assertEquals(1, appels.get());
    }

    @Test
    void lectureSansAppelAMs1() throws Exception {
        assertEquals(200, executer(filtre(Duration.ZERO), "GET"));
        assertEquals(0, appels.get());
    }

    @Test
    void reponseVideDeMs1Refusee() throws Exception {
        assertEquals(503, executer(new ComptesActifsFilter(() -> null, Duration.ZERO), "POST"));
    }
}
