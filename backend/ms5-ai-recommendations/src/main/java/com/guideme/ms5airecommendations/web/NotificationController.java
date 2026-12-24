package com.guideme.ms5airecommendations.web;

import org.springframework.security.access.prepost.PreAuthorize;
import com.guideme.ms5airecommendations.messaging.FluxNotificationsSse;
import com.guideme.ms5airecommendations.messaging.NotificationOffreEvent;
import com.guideme.ms5airecommendations.messaging.ProduitPublieEvent;
import com.guideme.ms5airecommendations.service.NotificationOffreService;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;

@RestController
@RequestMapping("/api/touristes")
public class NotificationController {

    private final FluxNotificationsSse flux;
    private final NotificationOffreService service;

    public NotificationController(FluxNotificationsSse flux, NotificationOffreService service) {
        this.flux = flux;
        this.service = service;
    }

    /** Flux temps reel : le touriste reste connecte et recoit les nouvelles offres de ses interets. */
    @PreAuthorize("@acces.touristeOuAdmin(#idTouriste)")
    @GetMapping(path = "/{idTouriste}/notifications/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter suivre(@PathVariable Long idTouriste) {
        return flux.abonner(idTouriste);
    }

    /** Declenche les notifications d'un produit publie (meme traitement que l'evenement Kafka de MS2). */
    @PostMapping("/offres-publiees")
    public List<NotificationOffreEvent> offrePubliee(@RequestBody ProduitPublieEvent produit) {
        return service.notifier(produit);
    }
}
