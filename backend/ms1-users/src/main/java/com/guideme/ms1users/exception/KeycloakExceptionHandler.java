package com.guideme.ms1users.exception;

import com.guideme.ms1users.keycloak.KeycloakException;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

@RestControllerAdvice
public class KeycloakExceptionHandler {

    /** Suppression impossible tant que le compte est lie a des donnees (documents, profils) : on conseille la desactivation. */
    @ExceptionHandler(org.springframework.dao.DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, Object>> integrite(org.springframework.dao.DataIntegrityViolationException ex) {
        Map<String, Object> corps = new LinkedHashMap<>();
        corps.put("timestamp", LocalDateTime.now());
        corps.put("status", 409);
        corps.put("message", "Opération impossible : ce compte est lié à d'autres données (documents, profils). Utilisez plutôt le statut DESACTIVE.");
        return ResponseEntity.status(HttpStatus.CONFLICT).body(corps);
    }

    @ExceptionHandler(KeycloakException.class)
    public ResponseEntity<Map<String, Object>> keycloak(KeycloakException ex) {
        HttpStatus statut = switch (ex.getType()) {
            case CONFLIT -> HttpStatus.CONFLICT;
            case REFUSE -> HttpStatus.BAD_REQUEST;
            case INDISPONIBLE -> HttpStatus.SERVICE_UNAVAILABLE;
        };
        Map<String, Object> corps = new LinkedHashMap<>();
        corps.put("timestamp", LocalDateTime.now());
        corps.put("status", statut.value());
        corps.put("message", statut == HttpStatus.SERVICE_UNAVAILABLE
                ? "Le service d'authentification est momentanement indisponible, reessayez plus tard." : ex.getMessage());
        return ResponseEntity.status(statut).body(corps);
    }
}
