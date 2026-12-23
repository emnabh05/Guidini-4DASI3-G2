package com.guideme.gateway.security;

import java.util.List;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.ReactiveSecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

/**
 * Contrat d'identite de transition pour les microservices qui lisent encore X-User-Id / X-User-Role :
 * 1. supprime TOUJOURS les en-tetes d'identite envoyes par le client (anti-falsification) ;
 * 2. si la requete porte un JWT Keycloak VALIDE (signature, issuer, audience, expiration verifies en amont par
 *    Spring Security), reconstruit X-User-Id (claim guidini_id) et X-User-Role (role metier) ;
 * 3. ajoute X-Gateway-Secret si une cle interne est configuree (les services refusent alors les acces directs).
 * Le JWT original est transmis tel quel (Authorization) : les services le revalident eux-memes.
 * Ces en-tetes disparaissent a la fin de la migration, quand tous les services lisent les claims du jeton.
 */
public class IdentityHeadersWebFilter implements WebFilter {

    public static final String HEADER_ID = "X-User-Id";
    public static final String HEADER_ROLE = "X-User-Role";
    public static final String HEADER_SECRET = "X-Gateway-Secret";
    /** Priorite en cas de plusieurs roles metier sur un meme compte. */
    private static final List<String> PRIORITE = List.of("ADMIN", "PRESTATAIRE", "GUIDE", "CHAUFFEUR", "TOURISTE");

    private final String secretInterne;

    public IdentityHeadersWebFilter(String secretInterne) {
        this.secretInterne = secretInterne;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        return ReactiveSecurityContextHolder.getContext()
                .flatMap(ctx -> Mono.justOrEmpty(ctx.getAuthentication()))
                .filter(JwtAuthenticationToken.class::isInstance).map(JwtAuthenticationToken.class::cast)
                .map(java.util.Optional::of).defaultIfEmpty(java.util.Optional.empty())
                .flatMap(auth -> chain.filter(exchange.mutate().request(exchange.getRequest().mutate().headers(h -> {
                    h.remove(HEADER_ID);
                    h.remove(HEADER_ROLE);
                    h.remove(HEADER_SECRET);
                    auth.ifPresent(a -> {
                        Jwt jwt = a.getToken();
                        Object id = jwt.getClaim("guidini_id");
                        if (id instanceof Number n && n.longValue() > 0) {
                            h.set(HEADER_ID, Long.toString(n.longValue()));
                        }
                        roleMetier(a).ifPresent(r -> h.set(HEADER_ROLE, r));
                    });
                    if (secretInterne != null && !secretInterne.isBlank()) {
                        h.set(HEADER_SECRET, secretInterne);
                    }
                }).build()).build()));
    }

    static java.util.Optional<String> roleMetier(JwtAuthenticationToken a) {
        List<String> roles = a.getAuthorities().stream().map(GrantedAuthority::getAuthority)
                .map(s -> s.startsWith("ROLE_") ? s.substring(5) : s).toList();
        return PRIORITE.stream().filter(roles::contains).findFirst();
    }
}
