package com.guidini.ms2.config;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import jakarta.servlet.http.HttpServletRequest;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

class PasserelleFilterTest {

    private HttpServletRequest passer(String cle, String secretRecu) throws Exception {
        MockHttpServletRequest requete = new MockHttpServletRequest();
        requete.addHeader("X-User-Id", "1");
        requete.addHeader("X-User-Role", "ADMIN");
        if (secretRecu != null) requete.addHeader("X-Gateway-Secret", secretRecu);
        MockFilterChain chaine = new MockFilterChain();
        new PasserelleFilter(cle).doFilter(requete, new MockHttpServletResponse(), chaine);
        return (HttpServletRequest) chaine.getRequest();
    }

    @Test
    void sansCleConfigureeLeFiltreEstInactif() throws Exception {
        assertEquals("1", passer("", null).getHeader("X-User-Id"));
    }

    @Test
    void accesDirectSansCleOuAvecMauvaiseCleEstAnonyme() throws Exception {
        for (String recu : new String[]{null, "mauvaise"}) {
            HttpServletRequest vue = passer("cle-interne", recu);
            assertNull(vue.getHeader("X-User-Id"));
            assertNull(vue.getHeader("x-user-role"));
            assertEquals(false, java.util.Collections.list(vue.getHeaderNames()).stream()
                    .anyMatch(n -> n.toLowerCase().startsWith("x-user")));
        }
    }

    @Test
    void requeteDeLaGatewayGardeSonIdentite() throws Exception {
        HttpServletRequest vue = passer("cle-interne", "cle-interne");
        assertEquals("1", vue.getHeader("X-User-Id"));
        assertEquals("ADMIN", vue.getHeader("X-User-Role"));
    }
}
