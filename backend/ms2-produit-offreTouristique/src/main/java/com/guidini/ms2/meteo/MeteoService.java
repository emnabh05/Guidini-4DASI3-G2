package com.guidini.ms2.meteo;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClientResponseException;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Météo des destinations. Chaque lieu est gardé 30 minutes en mémoire : le nombre d'appels à Open-Meteo ne dépend
 * pas du nombre de visiteurs. Si Open-Meteo ne répond pas, le lieu est simplement absent de la réponse.
 */
@Service
public class MeteoService {

    private static final Logger log = LoggerFactory.getLogger(MeteoService.class);
    static final Duration FRAICHEUR = Duration.ofMinutes(30);
    /** La grille compte 252 points, soit environ 3 000 par jour sur les 10 000 gratuits. */
    static final Duration FRAICHEUR_CARTE = Duration.ofHours(2);
    /** Délai avant de réessayer après une panne. */
    static final Duration REESSAI = Duration.ofMinutes(2);
    /** Une ville inconnue peut avoir été mal écrite, puis corrigée sous un autre nom : on la recherche rarement. */
    static final Duration VILLE_INCONNUE = Duration.ofHours(12);

    private record Entree(MeteoLieu meteo, Instant expiration) {}

    private final ClientOpenMeteo client;
    private final Map<String, Entree> cache = new ConcurrentHashMap<>();
    private CarteMeteo carte = CarteMeteo.VIDE;
    private Instant expirationCarte = Instant.EPOCH;

    @Autowired
    public MeteoService(@Value("${guidini.meteo.active}") boolean active, @Value("${guidini.meteo.url-villes}") String urlVilles,
                        @Value("${guidini.meteo.url-previsions}") String urlPrevisions) {
        this(active ? new ClientOpenMeteo(urlVilles, urlPrevisions) : null);
    }

    /** Client nul : météo désactivée. */
    MeteoService(ClientOpenMeteo client) {
        this.client = client;
    }

    /** Météo des lieux donnés, dans le même ordre. */
    public List<MeteoLieu> meteo(List<LieuMeteo> lieux) {
        if (client == null) return List.of();
        return lieux.parallelStream().map(this::meteo).filter(Objects::nonNull).toList();
    }

    /** Grille de la carte, partagée par tous les visiteurs. En cas de panne, la dernière connue est gardée. */
    public synchronized CarteMeteo carte() {
        if (client == null) return CarteMeteo.VIDE;
        if (expirationCarte.isBefore(Instant.now())) {
            try {
                carte = client.carte();
                expirationCarte = Instant.now().plus(FRAICHEUR_CARTE);
            } catch (RuntimeException e) {
                log.warn("Carte météo indisponible : {}", e.getClass().getSimpleName());
                expirationCarte = Instant.now().plus(REESSAI);
            }
        }
        return carte;
    }

    private MeteoLieu meteo(LieuMeteo lieu) {
        boolean place = lieu.latitude() != null && lieu.longitude() != null;
        String cle = place ? String.format(Locale.ROOT, "%.2f,%.2f", lieu.latitude(), lieu.longitude())
                : lieu.nom().trim().toLowerCase(Locale.ROOT);
        MeteoLieu meteo = cache.compute(cle, (c, connue) -> connue != null && connue.expiration().isAfter(Instant.now())
                ? connue : demander(lieu, place)).meteo();
        return meteo == null ? null : meteo.pour(lieu.nom());
    }

    private Entree demander(LieuMeteo lieu, boolean place) {
        try {
            Optional<double[]> position = place
                    ? Optional.of(new double[]{lieu.latitude(), lieu.longitude()}) : client.situer(lieu.nom());
            if (position.isEmpty()) {
                log.info("Météo : ville inconnue d'Open-Meteo « {} »", lieu.nom());
                return new Entree(null, Instant.now().plus(VILLE_INCONNUE));
            }
            return new Entree(client.meteo(lieu.nom(), position.get()[0], position.get()[1]), Instant.now().plus(FRAICHEUR));
        } catch (RuntimeException e) {
            log.warn("Météo indisponible pour « {} » : {}", lieu.nom(), e instanceof RestClientResponseException r
                    ? "HTTP " + r.getStatusCode().value() : e.getClass().getSimpleName());
            return new Entree(null, Instant.now().plus(REESSAI));
        }
    }
}
