package com.guidini.ms2.meteo;

import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.http.HttpClient;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.IntStream;

/** Appels REST à Open-Meteo (https://open-meteo.com) : gratuit et sans clé pour un usage non commercial. */
public class ClientOpenMeteo {

    /** Maximum proposé par Open-Meteo. */
    private static final int JOURS = 16;
    private static final int JOURS_PASSES = 7;
    private static final int HEURES = 24;
    /** Couches de la carte → mesures d'Open-Meteo. */
    private static final Map<String, String> COUCHES = Map.of("temperature", "temperature_2m", "pluie", "precipitation",
            "pression", "pressure_msl", "vent", "wind_speed_10m", "nuages", "cloud_cover");

    private final JsonMapper json = JsonMapper.builder().build();
    private final RestClient http;
    private final String urlVilles;
    private final String urlPrevisions;

    public ClientOpenMeteo(String urlVilles, String urlPrevisions) {
        this.urlVilles = urlVilles;
        this.urlPrevisions = urlPrevisions;
        var fabrique = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build());
        fabrique.setReadTimeout(Duration.ofSeconds(5));
        this.http = RestClient.builder().requestFactory(fabrique).build();
    }

    /** Coordonnées {latitude, longitude} d'une ville de Tunisie ; vide si elle est inconnue. */
    public Optional<double[]> situer(String ville) {
        JsonNode lieu = appeler(UriComponentsBuilder.fromUriString(urlVilles).path("/v1/search")
                .queryParam("name", "{ville}").queryParam("countryCode", "TN")
                .queryParam("language", "fr").queryParam("count", 1), ville.trim()).path("results").path(0);
        return lieu.isMissingNode() ? Optional.empty()
                : Optional.of(new double[]{lieu.path("latitude").asDouble(), lieu.path("longitude").asDouble()});
    }

    public MeteoLieu meteo(String nom, double latitude, double longitude) {
        JsonNode reponse = appeler(UriComponentsBuilder.fromUriString(urlPrevisions).path("/v1/forecast")
                .queryParam("latitude", latitude).queryParam("longitude", longitude)
                .queryParam("current", "temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m")
                .queryParam("hourly", "temperature_2m,apparent_temperature,weather_code,is_day,precipitation,precipitation_probability,"
                        + "wind_speed_10m,wind_direction_10m,relative_humidity_2m,cloud_cover,pressure_msl")
                .queryParam("daily", "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,"
                        + "precipitation_sum,wind_speed_10m_max,sunrise,sunset")
                .queryParam("timezone", "{fuseau}").queryParam("forecast_hours", HEURES)
                .queryParam("past_days", JOURS_PASSES).queryParam("forecast_days", JOURS), "Africa/Tunis");
        JsonNode actuel = reponse.path("current");
        if (actuel.isMissingNode()) throw new IllegalStateException("Réponse météo incomplète");
        Ciel ciel = Ciel.de(actuel.path("weather_code").asInt());
        return new MeteoLieu(nom, latitude, longitude, arrondi(actuel.path("temperature_2m")), arrondi(actuel.path("apparent_temperature")),
                ciel.description, ciel.icone(actuel.path("is_day")), arrondi(actuel.path("relative_humidity_2m")),
                arrondi(actuel.path("wind_speed_10m")), heures(reponse.path("hourly")), jours(reponse.path("daily")));
    }

    private static List<MeteoLieu.Heure> heures(JsonNode h) {
        List<MeteoLieu.Heure> heures = new ArrayList<>();
        for (int i = 0; i < h.path("time").size(); i++) {
            Ciel ciel = Ciel.de(h.path("weather_code").path(i).asInt());
            heures.add(new MeteoLieu.Heure(LocalDateTime.parse(h.path("time").path(i).asString()),
                    h.path("temperature_2m").path(i).asDouble(), h.path("apparent_temperature").path(i).asDouble(),
                    ciel.description, ciel.icone(h.path("is_day").path(i)), h.path("precipitation").path(i).asDouble(),
                    h.path("precipitation_probability").path(i).asInt(0), h.path("wind_speed_10m").path(i).asDouble(),
                    h.path("wind_direction_10m").path(i).asInt(0), h.path("relative_humidity_2m").path(i).asInt(0),
                    h.path("cloud_cover").path(i).asInt(0), arrondi(h.path("pressure_msl").path(i))));
        }
        return heures;
    }

    private static List<MeteoLieu.Jour> jours(JsonNode j) {
        List<MeteoLieu.Jour> jours = new ArrayList<>();
        for (int i = 0; i < j.path("time").size(); i++) {
            JsonNode max = j.path("temperature_2m_max").path(i);
            if (!max.isNumber()) continue; // derniers jours parfois encore vides
            Ciel ciel = Ciel.de(j.path("weather_code").path(i).asInt());
            jours.add(new MeteoLieu.Jour(LocalDate.parse(j.path("time").path(i).asString()),
                    arrondi(j.path("temperature_2m_min").path(i)), arrondi(max), ciel.description, ciel.icone,
                    j.path("precipitation_probability_max").path(i).asInt(0), j.path("precipitation_sum").path(i).asDouble(0),
                    arrondi(j.path("wind_speed_10m_max").path(i)), LocalDateTime.parse(j.path("sunrise").path(i).asString()),
                    LocalDateTime.parse(j.path("sunset").path(i).asString())));
        }
        return jours;
    }

    /** Mesures des 26 prochaines heures (la grille est gardée 2 heures) sur un point par degré, de la Tunisie et de ses abords. */
    public CarteMeteo carte() {
        List<Integer> latitudes = IntStream.rangeClosed(29, 40).boxed().toList();
        List<Integer> longitudes = IntStream.rangeClosed(0, 20).boxed().toList();
        List<String> lat = new ArrayList<>(), lon = new ArrayList<>();
        latitudes.forEach(a -> longitudes.forEach(o -> { lat.add(a.toString()); lon.add(o.toString()); }));
        JsonNode points = appeler(UriComponentsBuilder.fromUriString(urlPrevisions).path("/v1/forecast")
                .queryParam("latitude", String.join(",", lat)).queryParam("longitude", String.join(",", lon))
                .queryParam("hourly", String.join(",", COUCHES.values())).queryParam("forecast_hours", HEURES + 2)
                .queryParam("timezone", "{fuseau}"), "Africa/Tunis");
        if (points.size() != lat.size()) throw new IllegalStateException("Grille météo incomplète");
        List<LocalDateTime> heures = new ArrayList<>();
        points.path(0).path("hourly").path("time").forEach(h -> heures.add(LocalDateTime.parse(h.asString())));
        Map<String, double[][]> couches = new LinkedHashMap<>();
        COUCHES.forEach((nom, mesure) -> {
            double[][] valeurs = new double[heures.size()][points.size()];
            for (int h = 0; h < heures.size(); h++) {
                for (int p = 0; p < points.size(); p++) {
                    valeurs[h][p] = points.path(p).path("hourly").path(mesure).path(h).asDouble(0);
                }
            }
            couches.put(nom, valeurs);
        });
        return new CarteMeteo(latitudes, longitudes, heures, couches);
    }

    private static int arrondi(JsonNode valeur) {
        return (int) Math.round(valeur.asDouble());
    }

    private JsonNode appeler(UriComponentsBuilder adresse, String valeur) {
        return json.readTree(http.get().uri(adresse.encode().buildAndExpand(valeur).toUri()).retrieve().body(byte[].class));
    }

    /** Codes météo internationaux (OMM) utilisés par Open-Meteo, regroupés pour l'affichage. */
    enum Ciel {
        DEGAGE("Ciel dégagé", "soleil"), ECLAIRCIES("Quelques nuages", "eclaircies"), COUVERT("Couvert", "nuages"),
        BROUILLARD("Brouillard", "brouillard"), PLUIE("Pluie", "pluie"), NEIGE("Neige", "neige"), ORAGE("Orage", "orage");

        final String description;
        final String icone;

        Ciel(String description, String icone) {
            this.description = description;
            this.icone = icone;
        }

        String icone(JsonNode jour) {
            if (jour.asInt(1) != 0) return icone;
            return this == DEGAGE ? "lune" : this == ECLAIRCIES ? "nuit-nuageuse" : icone;
        }

        static Ciel de(int code) {
            return switch (code) {
                case 0 -> DEGAGE;
                case 1, 2 -> ECLAIRCIES;
                case 45, 48 -> BROUILLARD;
                case 71, 73, 75, 77, 85, 86 -> NEIGE;
                case 95, 96, 99 -> ORAGE;
                default -> code >= 51 && code <= 82 ? PLUIE : COUVERT;
            };
        }
    }
}
