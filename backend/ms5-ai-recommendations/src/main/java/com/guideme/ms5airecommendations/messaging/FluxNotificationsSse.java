package com.guideme.ms5airecommendations.messaging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArraySet;

/**
 * Notifications en temps reel (Server-Sent Events) : chaque touriste connecte garde un flux ouvert
 * et recoit un evenement "notification" des qu'une offre correspond a ses interets.
 */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
public class FluxNotificationsSse implements EmetteurNotifications {

    private static final Logger log = LoggerFactory.getLogger(FluxNotificationsSse.class);
    private static final long DUREE_MAX_MS = 30 * 60 * 1000L;

    private final Map<Long, Set<SseEmitter>> connexions = new ConcurrentHashMap<>();

    /** Ouvre un flux pour ce touriste ; il se ferme apres 30 min (le client se reconnecte seul). */
    public SseEmitter abonner(Long idTouriste) {
        SseEmitter flux = new SseEmitter(DUREE_MAX_MS);
        connexions.computeIfAbsent(idTouriste, id -> new CopyOnWriteArraySet<>()).add(flux);
        Runnable retirer = () -> retirer(idTouriste, flux);
        flux.onCompletion(retirer);
        flux.onTimeout(retirer);
        flux.onError(erreur -> retirer.run());
        try {
            flux.send(SseEmitter.event().name("connecte").data("ok"));
        } catch (IOException | IllegalStateException erreur) {
            retirer.run();
        }
        return flux;
    }

    @Override
    public void emettre(NotificationOffreEvent notification) {
        for (SseEmitter flux : connexions.getOrDefault(notification.idTouriste(), Set.of())) {
            try {
                flux.send(SseEmitter.event().name("notification")
                        .id(notification.typeRessource() + ":" + notification.idProduit() + ":" + notification.idTouriste()).data(notification));
            } catch (IOException | IllegalStateException erreur) {
                retirer(notification.idTouriste(), flux);
            }
        }
    }

    /** Ligne de commentaire periodique : garde la connexion ouverte a travers les proxys. */
    @Scheduled(fixedDelay = 15_000)
    void battement() {
        connexions.forEach((id, flux) -> flux.forEach(f -> {
            try {
                f.send(SseEmitter.event().comment("battement"));
            } catch (IOException | IllegalStateException erreur) {
                retirer(id, f);
            }
        }));
    }

    int nombreConnexions(Long idTouriste) {
        return connexions.getOrDefault(idTouriste, Set.of()).size();
    }

    private void retirer(Long idTouriste, SseEmitter flux) {
        Set<SseEmitter> flux1 = connexions.get(idTouriste);
        if (flux1 != null && flux1.remove(flux) && flux1.isEmpty()) {
            connexions.remove(idTouriste, flux1);
        }
        log.debug("Flux SSE ferme pour le touriste {}", idTouriste);
    }
}
