package com.guideme.ms5airecommendations.domain;

import jakarta.persistence.*;

import java.util.HashSet;
import java.util.Set;

/** Interets coches par le touriste a la creation de son compte. */
@Entity
@Table(name = "profils_interets")
public class InteretsTouriste {

    @Id
    private Long idTouriste;

    /** Codes des centres d'interet. */
    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "interets_selectionnes", joinColumns = @JoinColumn(name = "id_touriste"))
    @Column(name = "theme", length = 30)
    private Set<String> themes = new HashSet<>();

    protected InteretsTouriste() {
    }

    public InteretsTouriste(Long idTouriste, Set<String> themes) {
        this.idTouriste = idTouriste;
        this.themes = new HashSet<>(themes);
    }

    public Long getIdTouriste() {
        return idTouriste;
    }

    public Set<String> getThemes() {
        return themes;
    }
}
