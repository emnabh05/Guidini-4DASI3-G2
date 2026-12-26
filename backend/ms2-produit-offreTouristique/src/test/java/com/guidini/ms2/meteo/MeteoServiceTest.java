package com.guidini.ms2.meteo;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;

import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.*;

import static org.junit.jupiter.api.Assertions.*;

/** Météo vérifiée contre un faux Open-Meteo local : aucun appel réel. */
class MeteoServiceTest {

    private HttpServer serveur;
    private final List<String> appels = Collections.synchronizedList(new ArrayList<>());
    private int statut = 200;
    private MeteoService service;

    @BeforeEach
    void preparer() throws Exception {
        serveur = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        serveur.createContext("/", echange -> {
            String requete = echange.getRequestURI().getQuery();
            appels.add(echange.getRequestURI().getPath() + "?" + requete);
            String corps = echange.getRequestURI().getPath().equals("/v1/search")
                    ? requete.contains("name=Nulle part") ? "{\"generationtime_ms\":1}" : "{\"results\":[{\"latitude\":33.46,\"longitude\":9.02}]}"
                    : requete.contains("latitude=29,") ? grille() : """
                    {"current":{"temperature_2m":17.6,"relative_humidity_2m":41,"apparent_temperature":16.2,"is_day":0,"weather_code":0,"wind_speed_10m":18.2},
                     "hourly":{"time":["2026-12-25T19:00"],"temperature_2m":[17.4],"apparent_temperature":[16.1],"weather_code":[61],"is_day":[0],
                      "precipitation":[0.4],"precipitation_probability":[55],"wind_speed_10m":[12.3],"wind_direction_10m":[240],
                      "relative_humidity_2m":[52],"cloud_cover":[40],"pressure_msl":[1012.6]},
                     "daily":{"time":["2026-12-25","2026-12-26","2026-12-27"],"weather_code":[0,80,null],
                      "temperature_2m_max":[18.4,9,null],"temperature_2m_min":[12.6,8,null],"precipitation_probability_max":[null,35,null],
                      "precipitation_sum":[0,2.1,null],"wind_speed_10m_max":[20.2,31,null],
                      "sunrise":["2026-12-25T07:25","2026-12-26T07:26","2026-12-27T07:26"],"sunset":["2026-12-25T17:12","2026-12-26T17:13","2026-12-27T17:13"]}}""";
            byte[] octets = corps.getBytes(StandardCharsets.UTF_8);
            echange.sendResponseHeaders(statut, octets.length);
            echange.getResponseBody().write(octets);
            echange.close();
        });
        serveur.start();
        String url = "http://127.0.0.1:" + serveur.getAddress().getPort();
        service = new MeteoService(new ClientOpenMeteo(url, url));
    }

    @AfterEach
    void arreter() {
        serveur.stop(0);
    }

    /** 252 points ; la température du point n vaut n. */
    private static String grille() {
        return IntStream.range(0, 252).mapToObj(n -> """
                {"hourly":{"time":["2026-12-25T19:00"],"temperature_2m":[%d],"precipitation":[0],"pressure_msl":[1015],
                 "wind_speed_10m":[10],"cloud_cover":[null]}}""".formatted(n)).collect(Collectors.joining(",", "[", "]"));
    }

    private static LieuMeteo ville(String nom) {
        return new LieuMeteo(nom, null, null);
    }

    @Test
    void meteoActuelleEtPrevisionsParJour() {
        MeteoLieu douz = service.meteo(List.of(ville("Douz"))).get(0);
        assertEquals("Douz", douz.lieu());
        assertEquals(18, douz.temperature());
        assertEquals(18, douz.vent());
        assertEquals("lune", douz.icone(), "ciel dégagé la nuit");
        assertEquals(List.of(new MeteoLieu.Jour(LocalDate.of(2026, 12, 25), 13, 18, "Ciel dégagé", "soleil", 0, 0, 20,
                        LocalDateTime.of(2026, 12, 25, 7, 25), LocalDateTime.of(2026, 12, 25, 17, 12)),
                new MeteoLieu.Jour(LocalDate.of(2026, 12, 26), 8, 9, "Pluie", "pluie", 35, 2.1, 31,
                        LocalDateTime.of(2026, 12, 26, 7, 26), LocalDateTime.of(2026, 12, 26, 17, 13))), douz.jours());
        assertEquals(List.of(new MeteoLieu.Heure(LocalDateTime.of(2026, 12, 25, 19, 0), 17.4, 16.1, "Pluie", "pluie", 0.4, 55,
                12.3, 240, 52, 40, 1013)), douz.heures());
        assertTrue(appels.get(0).contains("name=Douz") && appels.get(0).contains("countryCode=TN"));
    }

    @Test
    void unLieuDejaConnuNeRappellePasOpenMeteo() {
        service.meteo(List.of(ville("Douz")));
        assertEquals("douz ", service.meteo(List.of(ville("douz "))).get(0).lieu());
        assertEquals(2, appels.size());
        service.meteo(List.of(new LieuMeteo("Café de l'oasis", 33.9, 8.13)));
        assertEquals(3, appels.size(), "avec des coordonnées, la ville n'est pas recherchée");
    }

    @Test
    void villeInconnuePanneOuMeteoDesactiveeNeBloquentRien() {
        assertEquals(List.of("Douz"), service.meteo(List.of(ville("Nulle part"), ville("Douz"))).stream().map(MeteoLieu::lieu).toList());
        statut = 500;
        assertEquals(List.of(), service.meteo(List.of(ville("Tozeur"))));
        int avant = appels.size();
        assertEquals(List.of(), service.meteo(List.of(ville("Tozeur"))));
        assertEquals(avant, appels.size(), "une panne n'est pas retentée aussitôt");
        assertEquals(List.of(), new MeteoService((ClientOpenMeteo) null).meteo(List.of(ville("Douz"))));
    }

    @Test
    void grilleDeLaCarteGardeeEnMemoire() {
        CarteMeteo carte = service.carte();
        assertEquals(12, carte.latitudes().size());
        assertEquals(21, carte.longitudes().size());
        assertEquals(251, carte.couches().get("temperature")[0][251]);
        assertEquals(0, carte.couches().get("nuages")[0][3]);
        assertSame(carte, service.carte());
        assertEquals(1, appels.size());
    }

    @Test
    void carteVideSiOpenMeteoEstEnPanne() {
        statut = 500;
        assertEquals(List.of(), service.carte().heures());
    }
}
