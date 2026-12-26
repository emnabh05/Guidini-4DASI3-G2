package com.guidini.ms2.meteo;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Grille météo de la Tunisie pour colorer la carte. {@code couches} : par mesure, puis par heure, une valeur par point ;
 * les points vont du sud au nord, puis d'ouest en est.
 */
public record CarteMeteo(List<Integer> latitudes, List<Integer> longitudes, List<LocalDateTime> heures,
                         Map<String, double[][]> couches) {
    static final CarteMeteo VIDE = new CarteMeteo(List.of(), List.of(), List.of(), Map.of());
}
