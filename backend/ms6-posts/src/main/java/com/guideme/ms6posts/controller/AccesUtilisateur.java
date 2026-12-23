package com.guideme.ms6posts.controller;

import com.guideme.ms6posts.config.KeycloakSecurity;
import com.guideme.ms6posts.exception.UnauthorizedException;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;

/**
 * Identite de l'appelant : uniquement celle du jeton Keycloak valide par Spring Security (claim guidini_id et realm
 * roles). Les en-tetes X-User-Id / X-User-Role et le parametre viewerId ne sont plus pris en compte :
 * aucune confiance n'est accordee a une identite fournie par le client.
 */
final class AccesUtilisateur {

    private static final List<String> PRIORITE = List.of("ADMIN", "PRESTATAIRE", "GUIDE", "CHAUFFEUR", "TOURISTE");

    private AccesUtilisateur() {}

    static Long identifiant(HttpServletRequest request) {
        Long id = KeycloakSecurity.idMetier();
        if (id == null) {
            throw new UnauthorizedException("Authentification requise.");
        }
        return id;
    }

    /** Lecteur connecte (id du jeton) ou null pour un visiteur anonyme ; {@code viewerIdParam} est ignore. */
    static Long identifiantOptionnel(HttpServletRequest request, Long viewerIdParam) {
        return KeycloakSecurity.idMetier();
    }

    static String role(HttpServletRequest request) {
        return PRIORITE.stream().filter(KeycloakSecurity::aRole).findFirst().orElse(null);
    }
}
