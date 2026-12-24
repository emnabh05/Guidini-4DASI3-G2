package com.guideme.ms5airecommendations.domain;

import java.time.LocalDate;

import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

/** Remise temporaire sur un produit de MS2 (MS2 ne gere pas les promotions). */
@Entity
@Table(name = "promotions")
public class Promotion {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    private Long idProduit;
    private int pourcentage;
    private LocalDate dateDebut;
    private LocalDate dateFin;

    protected Promotion() {
    }

    public Promotion(Long idProduit, int pourcentage, LocalDate dateDebut, LocalDate dateFin) {
        this.idProduit = idProduit;
        this.pourcentage = pourcentage;
        this.dateDebut = dateDebut;
        this.dateFin = dateFin;
    }

    public Long getId() { return id; }
    public Long getIdProduit() { return idProduit; }
    public int getPourcentage() { return pourcentage; }
    public LocalDate getDateDebut() { return dateDebut; }
    public LocalDate getDateFin() { return dateFin; }
}
