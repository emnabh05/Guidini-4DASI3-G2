package com.guideme.gateway.security;

import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.core.convert.converter.Converter;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;

/**
 * Convertit les Realm Roles Keycloak ({@code realm_access.roles}) en autorites {@code ROLE_*}.
 * Seuls les roles metier Guidini sont retenus (offline_access, uma_authorization, default-roles-* sont ignores).
 * A utiliser avec ReactiveJwtAuthenticationConverterAdapter.
 */
public class KeycloakJwtAuthenticationConverter implements Converter<Jwt, AbstractAuthenticationToken> {

    static final Set<String> ROLES_METIER = Set.of("TOURISTE", "PRESTATAIRE", "GUIDE", "CHAUFFEUR", "ADMIN");

    @Override
    public AbstractAuthenticationToken convert(Jwt jwt) {
        return new JwtAuthenticationToken(jwt, autorites(jwt), jwt.getSubject());
    }

    static Collection<GrantedAuthority> autorites(Jwt jwt) {
        Object acces = jwt.getClaim("realm_access");
        if (!(acces instanceof Map<?, ?> realmAccess) || !(realmAccess.get("roles") instanceof List<?> roles)) {
            return List.of();
        }
        return roles.stream()
                .filter(String.class::isInstance).map(String.class::cast)
                .filter(ROLES_METIER::contains)
                .<GrantedAuthority>map(r -> new SimpleGrantedAuthority("ROLE_" + r))
                .toList();
    }
}
