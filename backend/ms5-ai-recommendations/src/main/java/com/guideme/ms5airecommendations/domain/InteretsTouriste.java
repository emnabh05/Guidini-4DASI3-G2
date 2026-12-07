package com.guideme.ms5airecommendations.domain;

import jakarta.persistence.*;

import java.util.HashSet;
import java.util.Set;

/** Interets coches par le touriste a la creation de son compte. */
@Entity
@Table(name = "interets_touristes")
public class InteretsTouriste {

    @Id
    private Long idTouriste;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "interets_choisis", joinColumns = @JoinColumn(name = "id_touriste"))
    @Column(name = "theme")
    @Enumerated(EnumType.STRING)
    private Set<Theme> themes = new HashSet<>();

    protected InteretsTouriste() {
    }

    public InteretsTouriste(Long idTouriste, Set<Theme> themes) {
        this.idTouriste = idTouriste;
        this.themes = new HashSet<>(themes);
    }

    public Set<Theme> getThemes() {
        return themes;
    }
}
