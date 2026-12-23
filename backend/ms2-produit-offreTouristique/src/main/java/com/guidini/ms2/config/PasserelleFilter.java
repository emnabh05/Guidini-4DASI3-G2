package com.guidini.ms2.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.Enumeration;
import java.util.List;
import java.util.Set;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Confiance interne : MS2 ne fait confiance a X-User-Id / X-User-Role que s'ils viennent de la Gateway.
 * Si `guidini.gateway.secret` est defini, toute requete sans le bon X-Gateway-Secret perd ces en-tetes
 * (elle devient anonyme : 401 sur la gestion) ; un acces direct ne peut donc pas usurper une identite.
 * Sans cle configuree (developpement), le filtre est inactif.
 */
// Sprint 8 : plus utilise (l'identite vient du jeton Keycloak). Conserve jusqu'a la validation finale de la migration.
public class PasserelleFilter extends OncePerRequestFilter {
    static final String ENTETE_SECRET = "X-Gateway-Secret";
    private static final Set<String> IDENTITE = Set.of("x-user-id", "x-user-role");

    private final byte[] secret;

    public PasserelleFilter(@Value("${guidini.gateway.secret:}") String secret) {
        this.secret = secret == null ? new byte[0] : secret.getBytes(StandardCharsets.UTF_8);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (secret.length == 0) {
            chain.doFilter(request, response);
            return;
        }
        String recu = request.getHeader(ENTETE_SECRET);
        boolean autorise = recu != null
                && MessageDigest.isEqual(secret, recu.getBytes(StandardCharsets.UTF_8));
        chain.doFilter(autorise ? request : new SansIdentite(request), response);
    }

    /** Requete dont les en-tetes d'identite sont masques. */
    private static final class SansIdentite extends HttpServletRequestWrapper {
        SansIdentite(HttpServletRequest request) {
            super(request);
        }

        @Override
        public String getHeader(String name) {
            return IDENTITE.contains(name.toLowerCase()) ? null : super.getHeader(name);
        }

        @Override
        public Enumeration<String> getHeaders(String name) {
            return IDENTITE.contains(name.toLowerCase()) ? Collections.emptyEnumeration() : super.getHeaders(name);
        }

        @Override
        public Enumeration<String> getHeaderNames() {
            List<String> noms = Collections.list(super.getHeaderNames()).stream()
                    .filter(n -> !IDENTITE.contains(n.toLowerCase())).toList();
            return Collections.enumeration(noms);
        }
    }
}
