package com.guideme.ms1users.entity;

/** Decisions d'un administrateur gardees dans l'historique. */
public enum TypeActionAdmin {
    COMPTE_ACCEPTE("Compte accepté"),
    COMPTE_REFUSE("Compte refusé"),
    COMPTE_SUSPENDU("Compte suspendu"),
    COMPTE_REACTIVE("Compte réactivé"),
    COMPTE_DESACTIVE("Compte désactivé"),
    DOCUMENT_VALIDE("Document validé"),
    DOCUMENT_REFUSE("Document refusé");

    private final String libelle;

    TypeActionAdmin(String libelle) {
        this.libelle = libelle;
    }

    public String libelle() {
        return libelle;
    }

    public boolean surDocument() {
        return this == DOCUMENT_VALIDE || this == DOCUMENT_REFUSE;
    }
}
