package com.guidini.ms2.domain;

import jakarta.persistence.*;
import java.time.LocalTime;

@Entity
@Table(name = "etapes_circuit")
public class EtapeCircuit {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long idEtape;

    private Integer numeroJour;

    private Integer ordre;

    private String lieu;

    /** Ce que l'on y fait ; sans titre, le lieu sert de titre. */
    private String titre;

    @Enumerated(EnumType.STRING)
    private TypeEtape type;

    /** Temps sur place, ou duree du trajet. */
    private Integer dureeMinutes;

    private Boolean tempsFort;

    /** Activite proposee en option. */
    private Boolean optionnelle;

    private String imageUrl;

    /** Point exact sur la carte. Les deux sont renseignes, ou aucun. */
    private Double latitude;

    private Double longitude;

    private LocalTime heureDebut;

    private LocalTime heureFin;

    private Double distanceKm;

    @Lob
    private String description;

    // idProduit est represente par la cle etrangere de cette relation.
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "id_produit", nullable = false)
    private Produit produit;

    @com.fasterxml.jackson.annotation.JsonIgnore
    public Produit getProduit() {
        return produit;
    }

    // Utiliser Produit.ajouterEtape / supprimerEtape pour synchroniser la relation.
    void setProduit(Produit produit) {
        this.produit = produit;
    }

    public Long getIdProduit() {
        return produit == null ? null : produit.getIdProduit();
    }

    public EtapeCircuit() {
    }

    public Long getIdEtape() {
        return idEtape;
    }

    public void setIdEtape(Long idEtape) {
        this.idEtape = idEtape;
    }

    public Integer getNumeroJour() {
        return numeroJour;
    }

    public void setNumeroJour(Integer numeroJour) {
        this.numeroJour = numeroJour;
    }

    public Integer getOrdre() {
        return ordre;
    }

    public void setOrdre(Integer ordre) {
        this.ordre = ordre;
    }

    public String getLieu() {
        return lieu;
    }

    public void setLieu(String lieu) {
        this.lieu = lieu;
    }

    public LocalTime getHeureDebut() {
        return heureDebut;
    }

    public void setHeureDebut(LocalTime heureDebut) {
        this.heureDebut = heureDebut;
    }

    public LocalTime getHeureFin() {
        return heureFin;
    }

    public void setHeureFin(LocalTime heureFin) {
        this.heureFin = heureFin;
    }

    public Double getDistanceKm() {
        return distanceKm;
    }

    public void setDistanceKm(Double distanceKm) {
        this.distanceKm = distanceKm;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getTitre() {
        return titre;
    }

    public void setTitre(String titre) {
        this.titre = titre;
    }

    public TypeEtape getType() {
        return type;
    }

    public void setType(TypeEtape type) {
        this.type = type;
    }

    public Integer getDureeMinutes() {
        return dureeMinutes;
    }

    public void setDureeMinutes(Integer dureeMinutes) {
        this.dureeMinutes = dureeMinutes;
    }

    public Boolean getTempsFort() {
        return tempsFort;
    }

    public void setTempsFort(Boolean tempsFort) {
        this.tempsFort = tempsFort;
    }

    public Boolean getOptionnelle() {
        return optionnelle;
    }

    public void setOptionnelle(Boolean optionnelle) {
        this.optionnelle = optionnelle;
    }

    public String getImageUrl() {
        return imageUrl;
    }

    public void setImageUrl(String imageUrl) {
        this.imageUrl = imageUrl;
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

