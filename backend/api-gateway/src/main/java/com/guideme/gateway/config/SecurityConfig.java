package com.guideme.gateway.config;

import com.guideme.gateway.security.AudienceValidator;
import com.guideme.gateway.security.IdentityHeadersWebFilter;
import com.guideme.gateway.security.KeycloakJwtAuthenticationConverter;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.buffer.DataBuffer;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.ReactiveAuthenticationManager;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusReactiveJwtDecoder;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.ReactiveJwtAuthenticationConverterAdapter;
import org.springframework.security.config.annotation.web.reactive.EnableWebFluxSecurity;
import org.springframework.security.config.web.server.SecurityWebFiltersOrder;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.security.web.server.context.NoOpServerSecurityContextRepository;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.reactive.CorsConfigurationSource;
import org.springframework.web.cors.reactive.UrlBasedCorsConfigurationSource;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

/**
 * Securite centralisee de l'API Gateway (OAuth2 Resource Server reactif) : validation des access tokens Keycloak
 * (signature via JWKS, issuer, expiration, audience guidini-api), roles lus dans realm_access.roles, regles d'acces
 * par route. Les regles metier fines (propriete, statut du compte) restent dans chaque service, qui revalide le jeton.
 * Premiere regle correspondante gagnante : les routes les plus precises sont donc declarees en premier.
 */
@Configuration
@EnableWebFluxSecurity
public class SecurityConfig {

    @Bean
    SecurityWebFilterChain securite(ServerHttpSecurity http,
            @Value("${gateway.internal-secret:}") String secretInterne,
            CorsConfigurationSource cors) {
        http.csrf(ServerHttpSecurity.CsrfSpec::disable)
                .httpBasic(ServerHttpSecurity.HttpBasicSpec::disable)
                .formLogin(ServerHttpSecurity.FormLoginSpec::disable)
                .logout(ServerHttpSecurity.LogoutSpec::disable)
                .cors(c -> c.configurationSource(cors))
                .securityContextRepository(NoOpServerSecurityContextRepository.getInstance())
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((ex, cause) -> erreur(ex, HttpStatus.UNAUTHORIZED,
                                "Authentification requise ou jeton invalide ou expire."))
                        .accessDeniedHandler((ex, cause) -> erreur(ex, HttpStatus.FORBIDDEN, "Acces interdit.")))
                .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(
                        new ReactiveJwtAuthenticationConverterAdapter(new KeycloakJwtAuthenticationConverter())))
                        .authenticationEntryPoint((ex, cause) -> erreur(ex, HttpStatus.UNAUTHORIZED,
                                "Authentification requise ou jeton invalide ou expire."))
                        .accessDeniedHandler((ex, cause) -> erreur(ex, HttpStatus.FORBIDDEN, "Acces interdit.")))
                .addFilterAfter(new IdentityHeadersWebFilter(secretInterne), SecurityWebFiltersOrder.AUTHENTICATION)
                .authorizeExchange(a -> a
                        // --- Infrastructure ---
                        .pathMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                        .pathMatchers("/actuator/health/**", "/actuator/info", "/actuator/prometheus").permitAll()
                        .pathMatchers("/swagger-ui.html", "/swagger-ui/**", "/webjars/**", "/v3/api-docs/**",
                                "/ms?/v3/api-docs").permitAll()
                        .pathMatchers("/actuator/**").hasRole("ADMIN")
                        // --- MS1 : routes publiques (inscription et recherche de professionnels uniquement) ---
                        .pathMatchers(HttpMethod.POST, "/api/utilisateurs").permitAll()
                        .pathMatchers(HttpMethod.GET, "/api/professionnels").permitAll()
                        .pathMatchers(HttpMethod.GET, "/api/reservations/billet/*").permitAll()
                        // --- MS1 : administration ---
                        .pathMatchers("/api/admin/**").hasRole("ADMIN")
                        .pathMatchers(HttpMethod.GET, "/api/utilisateurs").hasRole("ADMIN")
                        .pathMatchers(HttpMethod.DELETE, "/api/utilisateurs/*").hasRole("ADMIN")
                        .pathMatchers("/api/auth/**", "/api/utilisateurs/**", "/api/documents/**",
                                "/api/professionnels/**").authenticated()
                        // --- MS2 : gestion reservee a l'administrateur ---
                        .pathMatchers(HttpMethod.GET, "/api/produits/gestion", "/api/produits/demandes-publication",
                                "/api/offresTouristiques/gestion", "/api/offresTouristiques/demandes-publication")
                        .hasRole("ADMIN")
                        .pathMatchers("/api/produits/*/accepter", "/api/produits/*/refuser", "/api/produits/*/publier",
                                "/api/offresTouristiques/*/accepter", "/api/offresTouristiques/*/refuser",
                                "/api/offresTouristiques/*/publier").hasRole("ADMIN")
                        // --- MS2 : gestion par le prestataire proprietaire (le service verifie la propriete) ---
                        .pathMatchers(HttpMethod.GET, "/api/produits/mes-publications",
                                "/api/offresTouristiques/mes-publications", "/api/produits/*/gestion",
                                "/api/offresTouristiques/*/gestion").hasAnyRole("ADMIN", "PRESTATAIRE")
                        // --- MS2 : catalogue public (lecture seule) ---
                        .pathMatchers(HttpMethod.GET, "/api/produits", "/api/produits/recherche", "/api/produits/*",
                                "/api/produits/categorie/*", "/api/produits/*/etapes", "/api/etapes/*",
                                "/api/offresTouristiques", "/api/offresTouristiques/recherche",
                                "/api/offresTouristiques/*", "/images/**").permitAll()
                        .pathMatchers("/api/produits/**", "/api/offresTouristiques/**", "/api/etapes/**",
                                "/api/images/**").hasAnyRole("ADMIN", "PRESTATAIRE")
                        // --- MS3, MS4, MS5 : connexion obligatoire (autorisations fines dans chaque service) ---
                        .pathMatchers("/api/reservations/**", "/api/paiements/**", "/api/missions/**",
                                "/api/invitations/**", "/api/offres/**", "/api/centres-interet/**",
                                "/api/touristes/**", "/api/recommandations/**").authenticated()
                        // --- MS6 : publications communautaires (lecture publique, ecriture authentifiee) ---
                        .pathMatchers(HttpMethod.GET, "/api/posts", "/api/posts/**", "/api/commentaires/**").permitAll()
                        .pathMatchers("/api/posts/**", "/api/commentaires/**").authenticated()
                        .anyExchange().authenticated());
        return http.build();
    }

    /** Cles publiques lues sur le JWKS (mises en cache) : Keycloak n'a pas besoin d'etre demarre avant la Gateway. */
    @Bean
    ReactiveJwtDecoder jwtDecoder(@Value("${guidini.security.jwk-set-uri}") String jwkSetUri,
            @Value("${guidini.security.issuer}") String issuer,
            @Value("${guidini.security.audience}") String audience) {
        NimbusReactiveJwtDecoder decoder = NimbusReactiveJwtDecoder.withJwkSetUri(jwkSetUri)
                .jwsAlgorithm(org.springframework.security.oauth2.jose.jws.SignatureAlgorithm.RS256).build();
        decoder.setJwtValidator(validateurs(issuer, audience));
        return decoder;
    }

    /** Signature deja verifiee par le decodeur ; ici : expiration, issuer et audience. */
    public static OAuth2TokenValidator<Jwt> validateurs(String issuer, String audience) {
        return new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer), new AudienceValidator(audience));
    }

    /** Pas de connexion par formulaire ni utilisateur par defaut : evite le mot de passe genere au demarrage. */
    @Bean
    ReactiveAuthenticationManager authenticationManagerInutilise() {
        return authentication -> Mono.empty();
    }

    /** CORS unique, au niveau de la Gateway : Angular (origines configurables) uniquement. */
    @Bean
    CorsConfigurationSource corsConfigurationSource(
            @Value("${gateway.cors.origins:http://localhost:4200}") List<String> origines) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(origines);
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept"));
        configuration.setAllowCredentials(false);
        configuration.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    private static Mono<Void> erreur(ServerWebExchange exchange, HttpStatus statut, String detail) {
        exchange.getResponse().setStatusCode(statut);
        exchange.getResponse().getHeaders().setContentType(MediaType.APPLICATION_PROBLEM_JSON);
        String corps = "{\"status\":" + statut.value() + ",\"detail\":\"" + detail + "\"}";
        DataBuffer tampon = exchange.getResponse().bufferFactory().wrap(corps.getBytes(StandardCharsets.UTF_8));
        return exchange.getResponse().writeWith(Mono.just(tampon));
    }
}
