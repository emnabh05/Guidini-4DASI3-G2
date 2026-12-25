package com.guidini.ms2.domain;

import jakarta.persistence.*;

/** Coin d'une zone de depart, dans l'ordre du trace. Les coins de meme numero forment une zone. */
@Embeddable
public class PointZone {

    @Column(nullable = false)
    private Double latitude;

    @Column(nullable = false)
    private Double longitude;

    /** Zone a laquelle appartient le coin (le rang de l'arret, si le depart se fait a des arrets) ; vide pour les zones uniques deja enregistrees. */
    private Integer numero;

    /** Vrai : le prestataire ne passe pas dans cette zone. */
    private Boolean exclusion;

    public PointZone() {
    }

    public PointZone(Double latitude, Double longitude, Integer numero, Boolean exclusion) {
        this.latitude = latitude;
        this.longitude = longitude;
        this.numero = numero;
        this.exclusion = exclusion;
    }

    public Integer getNumero() {
        return numero;
    }

    public void setNumero(Integer numero) {
        this.numero = numero;
    }

    public Boolean getExclusion() {
        return exclusion;
    }

    public void setExclusion(Boolean exclusion) {
        this.exclusion = exclusion;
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
