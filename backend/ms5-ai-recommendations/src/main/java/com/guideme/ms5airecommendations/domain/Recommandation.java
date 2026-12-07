package com.guideme.ms5airecommendations.domain;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "recommandations")
public class Recommandation {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private Long idTouriste;

    @Column(nullable = false)
    private LocalDateTime dateGeneration;

    private String destination;

    private String categorie;

    @Column(precision = 12, scale = 2)
    private BigDecimal budgetMax;

    @Column(length = 1000)
    private String preferences;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "lignes_recommandation", joinColumns = @JoinColumn(name = "id_recommandation"))
    @OrderColumn(name = "rang")
    private List<LigneRecommandation> resultats = new ArrayList<>();

    protected Recommandation() {
    }

    public Recommandation(Long idTouriste, String destination, String categorie, BigDecimal budgetMax,
            String preferences, List<LigneRecommandation> resultats) {
        this.idTouriste = idTouriste;
        this.destination = destination;
        this.categorie = categorie;
        this.budgetMax = budgetMax;
        this.preferences = preferences;
        this.resultats = new ArrayList<>(resultats);
        this.dateGeneration = LocalDateTime.now();
    }

    public Long getId() {
        return id;
    }

    public Long getIdTouriste() {
        return idTouriste;
    }

    public LocalDateTime getDateGeneration() {
        return dateGeneration;
    }

    public String getDestination() {
        return destination;
    }

    public String getCategorie() {
        return categorie;
    }

    public BigDecimal getBudgetMax() {
        return budgetMax;
    }

    public String getPreferences() {
        return preferences;
    }

    public List<LigneRecommandation> getResultats() {
        return resultats;
    }
}
