package com.guideme.ms5airecommendations.domain;

import jakarta.persistence.*;

import java.util.ArrayList;
import java.util.List;

/** Centre d'interet propose au touriste, avec les mots qui le signalent dans un texte. */
@Entity
@Table(name = "centres_interet")
public class CentreInteret {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Identifiant stable (DESERT, PLAGE...), non modifiable. */
    @Column(nullable = false, unique = true, updatable = false, length = 30)
    private String code;

    @Column(nullable = false, length = 100)
    private String libelle;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "mots_cles", joinColumns = @JoinColumn(name = "id_centre_interet"))
    @Column(name = "mot", nullable = false, length = 50)
    private List<String> motsCles = new ArrayList<>();

    protected CentreInteret() {
    }

    public CentreInteret(String code, String libelle, List<String> motsCles) {
        this.code = code;
        modifier(libelle, motsCles);
    }

    public void modifier(String libelle, List<String> motsCles) {
        this.libelle = libelle;
        this.motsCles.clear();
        this.motsCles.addAll(motsCles);
    }

    public Long getId() {
        return id;
    }

    public String getCode() {
        return code;
    }

    public String getLibelle() {
        return libelle;
    }

    public List<String> getMotsCles() {
        return motsCles;
    }
}
