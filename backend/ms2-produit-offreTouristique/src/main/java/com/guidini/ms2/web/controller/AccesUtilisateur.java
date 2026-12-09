package com.guidini.ms2.web.controller;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import java.util.Objects;

/**
 * MS2 ne verifie aucun jeton : l'authentification est faite en amont (api-gateway / MS1).
 * La requete transmise porte l'identite deja validee dans deux en-tetes :
 * X-User-Id (identifiant MS1) et X-User-Role (ADMIN, PRESTATAIRE, ...).
 * MS2 n'applique ici que ses regles metier (qui peut gerer quel produit/offre).
 */
final class AccesUtilisateur {
    static final String ENTETE_ID = "X-User-Id";
    static final String ENTETE_ROLE = "X-User-Role";

    private AccesUtilisateur() {}

    static Long identifiant(HttpServletRequest request) {
        String valeur = request.getHeader(ENTETE_ID);
        if (valeur == null || valeur.isBlank()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authentification requise.");
        }
        try {
            long id = Long.parseLong(valeur.trim());
            if (id <= 0) throw new NumberFormatException();
            return id;
        } catch (NumberFormatException ex) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Identifiant utilisateur invalide.");
        }
    }

    static boolean estAdmin(HttpServletRequest request) {
        return aRole(request, "ADMIN");
    }

    private static boolean aRole(HttpServletRequest request, String role) {
        String valeur = request.getHeader(ENTETE_ROLE);
        return valeur != null && role.equalsIgnoreCase(valeur.trim());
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
