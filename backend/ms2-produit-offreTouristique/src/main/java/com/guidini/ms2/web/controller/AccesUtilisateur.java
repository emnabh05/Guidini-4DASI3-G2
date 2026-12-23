package com.guidini.ms2.web.controller;

import com.guidini.ms2.config.KeycloakSecurity;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.Objects;

/**
 * Identite de l'appelant : elle provient UNIQUEMENT du jeton Keycloak valide par Spring Security
 * (claim guidini_id = identifiant MS1, realm roles = ROLE_*). Les en-tetes X-User-Id / X-User-Role ne sont plus lus :
 * un client ne peut donc plus usurper une identite, meme en appelant MS2 directement.
 * MS2 n'applique ici que ses regles metier (qui peut gerer quel produit/offre).
 */
final class AccesUtilisateur {

    private AccesUtilisateur() {}

    static Long identifiant(HttpServletRequest request) {
        Long id = KeycloakSecurity.idMetier();
        if (id == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentification requise.");
        }
        return id;
    }

    static boolean estAdmin(HttpServletRequest request) {
        return KeycloakSecurity.aRole("ADMIN");
    }

    private static boolean aRole(HttpServletRequest request, String role) {
        return KeycloakSecurity.aRole(role);
    }

    static Long gestionnaire(HttpServletRequest request) {
        Long id = identifiant(request);
        if (!estAdmin(request) && !aRole(request, "PRESTATAIRE")) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Role prestataire ou administrateur requis.");
        }
        return id;
    }

    static Long administrateur(HttpServletRequest request) {
        Long id = identifiant(request);
        if (!estAdmin(request)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Role administrateur requis.");
        }
        return id;
    }

    static void proprietaire(HttpServletRequest request, Long proprietaireId) {
        Long id = gestionnaire(request);
        if (!estAdmin(request) && !Objects.equals(id, proprietaireId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Cette ressource appartient a un autre utilisateur.");
        }
    }
}
