package com.guideme.ms6posts.enums;

/** Portée d'affichage du fil de publications par rapport à l'utilisateur courant. */
public enum PorteePosts {
    /** Publications publiques de tous les utilisateurs + publications (tous statuts) de l'utilisateur courant. */
    TOUS,
    /** Uniquement les publications de l'utilisateur courant (tous statuts). */
    MIENS,
    /** Uniquement les publications publiées des autres utilisateurs. */
    AUTRES
}

