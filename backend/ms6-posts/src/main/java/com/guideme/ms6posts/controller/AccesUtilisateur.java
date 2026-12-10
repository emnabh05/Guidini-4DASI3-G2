package com.guideme.ms6posts.controller;

import com.guideme.ms6posts.exception.UnauthorizedException;
import jakarta.servlet.http.HttpServletRequest;

/**
 * Extrait l'identité transmise par l'API Gateway dans les en-têtes X-User-Id et X-User-Role.
 * Aucune confiance n'est accordée à un identifiant d'auteur envoyé dans le corps JSON.
 */
final class AccesUtilisateur {

    static final String HEADER_USER_ID = "X-User-Id";
    static final String HEADER_USER_ROLE = "X-User-Role";

    private AccesUtilisateur() {}

    static Long identifiant(HttpServletRequest request) {
        String valeur = request.getHeader(HEADER_USER_ID);
        if (valeur == null || valeur.isBlank()) {
            throw new UnauthorizedException("Authentification requise (en-tête X-User-Id manquant).");
        }
        return parsePositif(valeur);
    }

    static Long identifiantOptionnel(HttpServletRequest request, Long viewerIdParam) {
        String valeur = request.getHeader(HEADER_USER_ID);
        if (valeur != null && !valeur.isBlank()) {
            return parsePositif(valeur);
        }
        return (viewerIdParam != null && viewerIdParam > 0) ? viewerIdParam : null;
    }

    static String role(HttpServletRequest request) {
        return request.getHeader(HEADER_USER_ROLE);
    }

    private static Long parsePositif(String valeur) {
        try {
            long id = Long.parseLong(valeur.trim());
            if (id <= 0) {
                throw new NumberFormatException();
            }
            return id;
        } catch (NumberFormatException ex) {
            throw new UnauthorizedException("Identifiant utilisateur invalide dans X-User-Id.");
        }
    }
}
