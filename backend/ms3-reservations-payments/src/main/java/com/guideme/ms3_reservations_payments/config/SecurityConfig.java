package com.guideme.ms3_reservations_payments.config;

import com.guideme.ms3_reservations_payments.client.Ms1ComptesClient;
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

/** MS3 : resource server Keycloak. Propriete des reservations/paiements dans {@link AccesMs3}, statut du compte dans le filtre. */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, Ms1ComptesClient ms1,
                                    @Value("${guidini.security.statut-compte-ttl:PT30S}") Duration ttl) throws Exception {
        http.csrf(c -> c.disable())
            .cors(Customizer.withDefaults())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(KeycloakSecurity.converter())))
            .exceptionHandling(e -> e
                .authenticationEntryPoint((req, res, ex) -> erreur(res, HttpStatus.UNAUTHORIZED,
                        "Authentification requise ou jeton invalide ou expire."))
                .accessDeniedHandler((req, res, ex) -> erreur(res, HttpStatus.FORBIDDEN, "Acces interdit.")))
            .addFilterAfter(new ComptesActifsFilter(ms1::moi, ComptesActifsFilter::ecriture, ttl),
                    BearerTokenAuthenticationFilter.class)
            .authorizeHttpRequests(a -> a
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/reservations/disponibilite").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/reservations/billet/*").permitAll()
                .requestMatchers("/actuator/health/**", "/actuator/info", "/actuator/prometheus", "/error", "/swagger-ui/**",
                        "/swagger-ui.html", "/v3/api-docs/**").permitAll()
                .requestMatchers("/actuator/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/reservations").hasRole("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/reservations/*").hasRole("ADMIN")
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
