package com.guideme.ms4missionsoffers.web;

import com.guideme.ms4missionsoffers.config.KeycloakSecurity;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.util.Objects;

/**
 * Identite de l'appelant lue dans le jeton Keycloak deja valide par Spring Security (signature, issuer, audience,
 * expiration) : claim guidini_id et realm role. Le role n'est plus lu dans un jeton signe par MS1.
 */
@Component
public class AccesMs4 {
    private static final java.util.List<String> PRIORITE = java.util.List.of("ADMIN", "PRESTATAIRE", "GUIDE", "CHAUFFEUR", "TOURISTE");

    public Identite identite() {
        Long id = KeycloakSecurity.idMetier();
        if (id != null) {
            for (String role : PRIORITE) {
                if (KeycloakSecurity.aRole(role)) return new Identite(id, role);
            }
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    }

    public static void exiger(boolean autorise) {
        if (!autorise) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    public record Identite(long id, String role) {
        public boolean agence() { return role.equals("PRESTATAIRE") || role.equals("ADMIN"); }

        public boolean professionnel() { return role.equals("GUIDE") || role.equals("CHAUFFEUR"); }

        public boolean est(Long proprietaire) { return Objects.equals(id, proprietaire); }

        public long agence(Long proprietaire) {
            exiger(agence() && est(proprietaire));
            return id;
        }

        public void professionnel(Long proprietaire) {
            exiger(professionnel() && est(proprietaire));
        }
    }
}
