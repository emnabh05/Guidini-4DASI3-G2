package com.guideme.ms1users.config;

import com.guideme.ms1users.repository.UtilisateurRepository;
import com.guideme.ms1users.security.AudienceValidator;
import com.guideme.ms1users.security.CompteActifFilter;
import com.guideme.ms1users.security.KeycloakJwtAuthenticationConverter;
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
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.web.authentication.BearerTokenAuthenticationFilter;
import org.springframework.security.web.SecurityFilterChain;

/**
 * MS1 est un OAuth2 Resource Server : il valide les access tokens Keycloak (signature via JWKS, issuer, expiration,
 * audience guidini-api) et lit les roles dans realm_access.roles. Les regles fines (propriete, statut) sont dans
 * les services et dans {@link CompteActifFilter}.
 */
@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain filterChain(HttpSecurity http, UtilisateurRepository utilisateurs) throws Exception {
        CompteActifFilter compteActif = new CompteActifFilter(utilisateurs);
        http
            .csrf(csrf -> csrf.disable())
            .cors(Customizer.withDefaults())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .oauth2ResourceServer(o -> o.jwt(j -> j.jwtAuthenticationConverter(new KeycloakJwtAuthenticationConverter())))
            .exceptionHandling(e -> e
                .authenticationEntryPoint((req, res, ex) -> erreur(res, HttpStatus.UNAUTHORIZED,
                        "Authentification requise ou jeton invalide ou expire."))
                .accessDeniedHandler((req, res, ex) -> erreur(res, HttpStatus.FORBIDDEN, "Acces interdit.")))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**").permitAll()
                .requestMatchers("/actuator/health/**", "/actuator/info", "/actuator/prometheus").permitAll()
                .requestMatchers("/actuator/**").hasRole("ADMIN")
                .requestMatchers("/error").permitAll()
                // Inscription publique (le role ADMIN est refuse par le service) et recherche publique de professionnels.
                .requestMatchers(HttpMethod.POST, "/api/utilisateurs").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/professionnels").permitAll()
                .requestMatchers("/api/admin/**").hasRole("ADMIN")
                .requestMatchers(HttpMethod.GET, "/api/utilisateurs").hasRole("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/utilisateurs/*").hasRole("ADMIN")
                .anyRequest().authenticated()
            )
            .addFilterAfter(compteActif, BearerTokenAuthenticationFilter.class);
        return http.build();
    }

    /** Cles publiques lues (puis mises en cache) sur le JWKS : Keycloak n'a pas besoin d'etre up au demarrage. */
    @Bean
    public JwtDecoder jwtDecoder(@Value("${guidini.security.jwk-set-uri}") String jwkSetUri,
                                 @Value("${guidini.security.issuer}") String issuer,
                                 @Value("${guidini.security.audience}") String audience) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwkSetUri)
                .jwsAlgorithm(org.springframework.security.oauth2.jose.jws.SignatureAlgorithm.RS256).build();
        decoder.setJwtValidator(validateurs(issuer, audience));
        return decoder;
    }

    /** Signature deja verifiee par le decodeur ; ici : expiration, issuer et audience. */
    public static OAuth2TokenValidator<Jwt> validateurs(String issuer, String audience) {
        return new DelegatingOAuth2TokenValidator<>(
                JwtValidators.createDefaultWithIssuer(issuer), new AudienceValidator(audience));
    }

    private static void erreur(jakarta.servlet.http.HttpServletResponse res, HttpStatus statut, String detail)
            throws java.io.IOException {
        res.setStatus(statut.value());
        res.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        res.setCharacterEncoding("UTF-8");
        res.getWriter().write("{\"status\":" + statut.value() + ",\"detail\":\"" + detail + "\"}");
    }
}
