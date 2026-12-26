package com.guidini.ms2.domain;

import jakarta.persistence.*;
import java.time.LocalTime;

/** Arret ou le prestataire passe chercher des clients. Son rang est sa place dans la liste du produit. */
@Embeddable
public class ArretDepart {

    @Column(nullable = false)
    private String nom;

    private LocalTime heure;

    /** Point exact sur la carte. Les deux sont renseignes, ou aucun. */
    private Double latitude;

    private Double longitude;

    public ArretDepart() {
    }

    public ArretDepart(String nom, LocalTime heure, Double latitude, Double longitude) {
        this.nom = nom;
        this.heure = heure;
        this.latitude = latitude;
        this.longitude = longitude;
    }

    public String getNom() {
        return nom;
    }

    public void setNom(String nom) {
        this.nom = nom;
    }

    public LocalTime getHeure() {
        return heure;
    }

    public void setHeure(LocalTime heure) {
        this.heure = heure;
    }

    public Double getLatitude() {
        return latitude;
    }

    public void setLatitude(Double latitude) {
        this.latitude = latitude;
    }

    public Double getLongitude() {
        return longitude;
    }

    public void setLongitude(Double longitude) {
        this.longitude = longitude;
    }
}
