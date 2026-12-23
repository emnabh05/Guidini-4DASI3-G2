package com.guideme.ms1users.keycloak;

/** Erreur d'appel a l'API d'administration Keycloak. {@link Type} permet de choisir le code HTTP renvoye. */
public class KeycloakException extends RuntimeException {

    public enum Type { CONFLIT, REFUSE, INDISPONIBLE }

    private final Type type;

    public KeycloakException(Type type, String message) {
        super(message);
        this.type = type;
    }

    public KeycloakException(Type type, String message, Throwable cause) {
        super(message, cause);
        this.type = type;
    }

    public Type getType() {
        return type;
    }
}
