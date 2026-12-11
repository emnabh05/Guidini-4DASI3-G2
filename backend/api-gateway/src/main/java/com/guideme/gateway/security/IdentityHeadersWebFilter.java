package com.guideme.gateway.security;

import io.jsonwebtoken.JwtException;
import java.util.List;
import org.springframework.http.HttpHeaders;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

/**
 * Contrat d'identite commun a tous les microservices :
 * 1. supprime TOUJOURS les en-tetes d'identite envoyes par le client (anti-falsification) ;
 * 2. si un JWT MS1 valide est present, pose X-User-Id et X-User-Role et authentifie la requete ;
 * 3. sinon la requete reste anonyme : les regles de SecurityConfig repondent 401 sur les routes protegees
 *    (un jeton invalide ou expire sur une route publique n'empeche donc pas la consultation).
 * Si une cle interne est configuree, elle est ajoutee pour que les services refusent les acces directs.
 */
public class IdentityHeadersWebFilter implements WebFilter {

    public static final String HEADER_ID = "X-User-Id";
    public static final String HEADER_ROLE = "X-User-Role";
    public static final String HEADER_SECRET = "X-Gateway-Secret";

    private final JwtVerifier verifier;
    private final String secretInterne;

    public IdentityHeadersWebFilter(JwtVerifier verifier, String secretInterne) {
        this.verifier = verifier;
        this.secretInterne = secretInterne;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        ServerHttpRequest.Builder requete = exchange.getRequest().mutate().headers(h -> {
            h.remove(HEADER_ID);
            h.remove(HEADER_ROLE);
            h.remove(HEADER_SECRET);
        });

        UsernamePasswordAuthenticationToken authentification = null;
        String autorisation = exchange.getRequest().getHeaders().getFirst(HttpHeaders.AUTHORIZATION);
        if (autorisation != null && autorisation.regionMatches(true, 0, "Bearer ", 0, 7)) {
            try {
                JwtVerifier.Identite identite = verifier.verifier(autorisation.substring(7).trim());
                requete.header(HEADER_ID, Long.toString(identite.id()));
                requete.header(HEADER_ROLE, identite.role());
                authentification = UsernamePasswordAuthenticationToken.authenticated(
                        Long.toString(identite.id()), null,
                        List.of(new SimpleGrantedAuthority("ROLE_" + identite.role())));
            } catch (JwtException | IllegalArgumentException ex) {
                // jeton invalide ou expire : requete anonyme, sans rien journaliser du jeton
            }
        }
        if (secretInterne != null && !secretInterne.isBlank()) {
            requete.header(HEADER_SECRET, secretInterne);
        }

        Mono<Void> suite = chain.filter(exchange.mutate().request(requete.build()).build());
        return authentification == null ? suite
                : suite.contextWrite(ReactiveSecurityContextHolder.withAuthentication(authentification));
    }
}
