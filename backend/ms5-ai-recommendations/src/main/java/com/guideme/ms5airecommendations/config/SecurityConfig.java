package com.guideme.ms5airecommendations.config;

import com.guideme.ms5airecommendations.client.ProfilTouristeClient;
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

/** MS5 : resource server Keycloak ; propriete des donnees d'un touriste dans {@link AccesMs5}. */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    /** MS1 fait foi sur le statut du compte (remplacable dans les tests). */
    @Bean
    ComptesActifsFilter.Annuaire annuaireComptes(ProfilTouristeClient ms1) {
        return ms1::moi;
    }

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, ComptesActifsFilter.Annuaire annuaire,
                                    @Value("${guidini.security.statut-compte-ttl:PT30S}") Duration ttl) throws Exception {
        http.csrf(c -> c.disable())
            .cors(Customizer.withDefaults())
            .headers(h -> h.frameOptions(f -> f.sameOrigin()))
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(KeycloakSecurity.converter())))
            .exceptionHandling(e -> e
                .authenticationEntryPoint((req, res, ex) -> erreur(res, HttpStatus.UNAUTHORIZED,
                        "Authentification requise ou jeton invalide ou expire."))
                .accessDeniedHandler((req, res, ex) -> erreur(res, HttpStatus.FORBIDDEN, "Acces interdit.")))
            .addFilterAfter(new ComptesActifsFilter(annuaire, ComptesActifsFilter::ecriture, ttl),
                    BearerTokenAuthenticationFilter.class)
            .authorizeHttpRequests(a -> a
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/actuator/health/**", "/actuator/info", "/actuator/prometheus", "/error", "/swagger-ui/**",
                        "/swagger-ui.html", "/v3/api-docs/**").permitAll()
                .requestMatchers("/h2-console/**").denyAll()
                .requestMatchers("/actuator/**").hasRole("ADMIN")
                // Declenchement manuel des notifications d'offre : reserve a l'administrateur
                .requestMatchers(HttpMethod.POST, "/api/touristes/offres-publiees").hasRole("ADMIN")
                // Catalogue des centres d'interet : lecture pour tout compte connecte, gestion par l'administrateur
                .requestMatchers(HttpMethod.GET, "/api/centres-interet", "/api/centres-interet/*").authenticated()
                .requestMatchers("/api/centres-interet/**").hasRole("ADMIN")
                // Promotions : lecture pour tout compte connecte, gestion par l'administrateur
                .requestMatchers(HttpMethod.GET, "/api/promotions").authenticated()
                .requestMatchers("/api/promotions/**").hasRole("ADMIN")
                .anyRequest().authenticated());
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
