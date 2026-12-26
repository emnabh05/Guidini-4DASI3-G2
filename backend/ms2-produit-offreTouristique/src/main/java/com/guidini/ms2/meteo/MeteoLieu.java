package com.guidini.ms2.meteo;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

/**
 * Météo d'un lieu, à l'heure de Tunis : températures en °C, vent en km/h, pluie en mm, pression en hPa ;
 * humidité, nuages et risque de pluie en %. {@code heures} : les 24 prochaines. {@code jours} : 7 passés, puis 16 à venir.
 */
public record MeteoLieu(String lieu, double latitude, double longitude, int temperature, int ressenti, String description,
                        String icone, int humidite, int vent, List<Heure> heures, List<Jour> jours) {

    public record Heure(LocalDateTime heure, double temperature, double ressenti, String description, String icone, double pluie,
                        int risquePluie, double vent, int directionVent, int humidite, int nuages, int pression) {}

    public record Jour(LocalDate date, int min, int max, String description, String icone, int risquePluie, double pluie,
                       int vent, LocalDateTime lever, LocalDateTime coucher) {}

    MeteoLieu pour(String nom) {
        return new MeteoLieu(nom, latitude, longitude, temperature, ressenti, description, icone, humidite, vent, heures, jours);
    }

    /** Sans prévisions, pour les cartes du catalogue. */
    public MeteoLieu resume() {
        return new MeteoLieu(lieu, latitude, longitude, temperature, ressenti, description, icone, humidite, vent, List.of(), List.of());
    }
}
