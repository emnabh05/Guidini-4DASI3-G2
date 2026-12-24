package com.guideme.ms3_reservations_payments.config;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/**
 * Validation des access tokens Keycloak (OAuth2 Resource Server) : signature via JWKS, issuer, expiration, audience,
 * roles lus dans realm_access.roles, identifiant metier dans le claim guidini_id. Identique dans tous les services.
 */
public final class KeycloakSecurity {

    /** Roles metier Guidini (offline_access, uma_authorization, default-roles-* sont ignores). */
    public static final Set<String> ROLES_METIER = Set.of("TOURISTE", "PRESTATAIRE", "GUIDE", "CHAUFFEUR", "ADMIN");

    private KeycloakSecurity() {}

    /** Cles publiques lues (puis mises en cache) sur le JWKS : Keycloak n'a pas besoin d'etre demarre avant le service. */
    public static JwtDecoder decoder(String jwkSetUri, String issuer, String audience) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwkSetUri).jwsAlgorithm(SignatureAlgorithm.RS256).build();
        decoder.setJwtValidator(validateurs(issuer, audience));
        return decoder;
    }

    /** Signature deja verifiee par le decodeur ; ici : expiration, issuer et audience. */
    public static OAuth2TokenValidator<Jwt> validateurs(String issuer, String audience) {
        return new DelegatingOAuth2TokenValidator<>(JwtValidators.createDefaultWithIssuer(issuer), jwt ->
                jwt.getAudience() != null && jwt.getAudience().contains(audience)
                        ? OAuth2TokenValidatorResult.success()
                        : OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Audience attendue absente du jeton.", null)));
    }

    public static JwtAuthenticationConverter converter() {
        JwtAuthenticationConverter c = new JwtAuthenticationConverter();
        c.setJwtGrantedAuthoritiesConverter(KeycloakSecurity::autorites);
        return c;
    }

    static Collection<GrantedAuthority> autorites(Jwt jwt) {
        Object acces = jwt.getClaim("realm_access");
        if (!(acces instanceof Map<?, ?> realmAccess) || !(realmAccess.get("roles") instanceof List<?> roles)) {
            return List.of();
        }
        return roles.stream().filter(String.class::isInstance).map(String.class::cast).filter(ROLES_METIER::contains)
                .<GrantedAuthority>map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList();
    }

    // ---- identite de l'appelant (jamais lue dans un en-tete fourni par le client) ----

    public static Authentication authentification() {
        return SecurityContextHolder.getContext().getAuthentication();
    }

    /** Identifiant metier (claim guidini_id, non modifiable par l'utilisateur) ou null. */
    public static Long idMetier() {
        if (authentification() instanceof JwtAuthenticationToken t && t.getToken().getClaim("guidini_id") instanceof Number n
                && n.longValue() > 0) {
            return n.longValue();
        }
        return null;
    }

    public static boolean aRole(String role) {
        Authentication a = authentification();
        return a != null && a.isAuthenticated() && a.getAuthorities().stream()
                .anyMatch(g -> g.getAuthority().equals("ROLE_" + role));
    }
}
