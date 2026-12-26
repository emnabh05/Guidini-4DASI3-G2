package com.guidini.ms2.meteo;

/** Lieu dont on veut la météo ; sans coordonnées, il est cherché en Tunisie par son nom. */
public record LieuMeteo(String nom, Double latitude, Double longitude) {}
