package com.guidini.ms2.config;

import com.guidini.ms2.client.Ms1Client;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;

/**
 * MS2 est un OAuth2 Resource Server : l'identite vient du jeton Keycloak (signature, issuer, audience, expiration
 * verifies ici meme), jamais d'un en-tete. Les memes regles de routes que la Gateway sont appliquees (acces direct
 * a MS2 compris) ; les regles de propriete restent dans les controleurs et services,
 * le statut du compte est controle pour toute ecriture par ComptesActifsFilter.
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, Ms1Client ms1,
                                    @Value("${guidini.security.statut-compte-ttl:PT30S}") Duration ttl,
                                    @Value("${spring.h2.console.enabled:false}") boolean consoleH2) throws Exception {
        http.csrf(c -> c.disable())
            .cors(Customizer.withDefaults())
            .headers(h -> h.frameOptions(f -> f.sameOrigin()))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(KeycloakSecurity.converter())))
            .exceptionHandling(e -> e
                .authenticationEntryPoint((req, res, ex) -> erreur(res, HttpStatus.UNAUTHORIZED,
                        "Authentification requise ou jeton invalide ou expire."))
                .accessDeniedHandler((req, res, ex) -> erreur(res, HttpStatus.FORBIDDEN, "Acces interdit.")))
            .addFilterAfter(new ComptesActifsFilter(ms1::moi, ttl), BearerTokenAuthenticationFilter.class)
            .authorizeHttpRequests(a -> {
                a.requestMatchers(HttpMethod.OPTIONS, "/**").permitAll();
                a.requestMatchers("/actuator/health/**", "/actuator/info", "/actuator/prometheus").permitAll();
                a.requestMatchers("/actuator/**").hasRole("ADMIN");
                a.requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**", "/error").permitAll();
                if (consoleH2) {
                    a.requestMatchers("/h2-console/**").permitAll(); // developpement local uniquement
                }
                // --- gestion reservee a l'administrateur ---
                a.requestMatchers(HttpMethod.GET, "/api/produits/gestion", "/api/produits/demandes-publication",
                        "/api/offresTouristiques/gestion", "/api/offresTouristiques/demandes-publication").hasRole("ADMIN");
                a.requestMatchers("/api/produits/*/accepter", "/api/produits/*/refuser", "/api/produits/*/publier",
                        "/api/offresTouristiques/*/accepter", "/api/offresTouristiques/*/refuser",
                        "/api/offresTouristiques/*/publier").hasRole("ADMIN");
                a.requestMatchers("/api/produits/*/date").hasRole("ADMIN");
                // --- gestion par le prestataire proprietaire (le service verifie la propriete) ---
                a.requestMatchers(HttpMethod.GET, "/api/produits/mes-publications", "/api/offresTouristiques/mes-publications",
                        "/api/produits/*/gestion", "/api/offresTouristiques/*/gestion").hasAnyRole("ADMIN", "PRESTATAIRE");
                // --- catalogue public (lecture seule) ---
                a.requestMatchers(HttpMethod.GET, "/api/produits", "/api/produits/recherche", "/api/produits/*",
                        "/api/produits/categorie/*", "/api/produits/*/etapes", "/api/etapes/*",
                        "/api/offresTouristiques", "/api/offresTouristiques/recherche", "/api/offresTouristiques/*",
                        "/images/**").permitAll();
                a.requestMatchers("/api/produits/**", "/api/offresTouristiques/**", "/api/etapes/**", "/api/images/**")
                        .hasAnyRole("ADMIN", "PRESTATAIRE");
                a.anyRequest().authenticated();
            });
        return http.build();
    }

    @Bean
    JwtDecoder jwtDecoder(@Value("${guidini.security.jwk-set-uri}") String jwkSetUri,
                          @Value("${guidini.security.issuer}") String issuer,
                          @Value("${guidini.security.audience}") String audience) {
        return KeycloakSecurity.decoder(jwkSetUri, issuer, audience);
    }

    private static void erreur(jakarta.servlet.http.HttpServletResponse res, HttpStatus statut, String detail)
            throws java.io.IOException {
        res.setStatus(statut.value());
        res.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        res.setCharacterEncoding("UTF-8");
        res.getWriter().write("{\"status\":" + statut.value() + ",\"detail\":\"" + detail + "\"}");
    }
}
