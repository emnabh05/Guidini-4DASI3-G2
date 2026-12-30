package com.guideme.ms1users.exception;

import com.guideme.ms1users.keycloak.KeycloakException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/** Toutes les erreurs de MS1 sont retournees au format RFC 9457 (application/problem+json). */
@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ProblemDetail> notFound(ResourceNotFoundException ex) {
        return probleme(HttpStatus.NOT_FOUND, "Ressource introuvable", ex.getMessage());
    }

    @ExceptionHandler(EmailAlreadyUsedException.class)
    public ResponseEntity<ProblemDetail> emailUtilise(EmailAlreadyUsedException ex) {
        return probleme(HttpStatus.CONFLICT, "Email deja utilise", ex.getMessage());
    }

    @ExceptionHandler(ProfilAlreadyExistsException.class)
    public ResponseEntity<ProblemDetail> profilExiste(ProfilAlreadyExistsException ex) {
        return probleme(HttpStatus.CONFLICT, "Profil deja existant", ex.getMessage());
    }

    @ExceptionHandler(InvalidRoleException.class)
    public ResponseEntity<ProblemDetail> roleInvalide(InvalidRoleException ex) {
        return probleme(HttpStatus.BAD_REQUEST, "Role invalide", ex.getMessage());
    }

    @ExceptionHandler(InvalidOperationException.class)
    public ResponseEntity<ProblemDetail> operationInvalide(InvalidOperationException ex) {
        return probleme(HttpStatus.BAD_REQUEST, "Operation invalide", ex.getMessage());
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ProblemDetail> validation(MethodArgumentNotValidException ex) {
        Map<String, String> erreurs = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors().forEach(e -> erreurs.put(e.getField(), e.getDefaultMessage()));
        ResponseEntity<ProblemDetail> reponse = probleme(HttpStatus.BAD_REQUEST, "Donnees invalides",
                "Certains champs sont invalides.");
        reponse.getBody().setProperty("errors", erreurs);
        return reponse;
    }

    /** Corps absent, JSON mal ecrit ou valeur inconnue (par exemple un role qui n'existe pas). */
    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ProblemDetail> jsonIllisible(HttpMessageNotReadableException ex) {
        return probleme(HttpStatus.BAD_REQUEST, "Requete illisible",
                "Le corps de la requete est absent, mal ecrit ou contient une valeur inconnue.");
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ProblemDetail> statut(ResponseStatusException ex) {
        HttpStatus statut = HttpStatus.valueOf(ex.getStatusCode().value());
        String detail = ex.getReason() != null ? ex.getReason() : statut.getReasonPhrase();
        return probleme(statut, statut.getReasonPhrase(), detail);
    }

    @ExceptionHandler(KeycloakException.class)
    public ResponseEntity<ProblemDetail> keycloak(KeycloakException ex) {
        HttpStatus statut = ex.getType() == KeycloakException.Type.INDISPONIBLE
                ? HttpStatus.SERVICE_UNAVAILABLE : HttpStatus.BAD_GATEWAY;
        return probleme(statut, "Service d'authentification", "Le service d'authentification est indisponible ou a refuse la demande.");
    }

    private ResponseEntity<ProblemDetail> probleme(HttpStatus statut, String titre, String detail) {
        ProblemDetail pd = ProblemDetail.forStatusAndDetail(statut, detail);
        pd.setTitle(titre);
        pd.setProperty("timestamp", Instant.now());
        pd.setProperty("message", detail); // compatibilite avec le front (e.error.message)
        return ResponseEntity.status(statut).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(pd);
    }
}