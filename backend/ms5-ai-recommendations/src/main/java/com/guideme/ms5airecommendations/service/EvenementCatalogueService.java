package com.guideme.ms5airecommendations.service;

import com.guideme.ms5airecommendations.client.OffreDto;
import com.guideme.ms5airecommendations.client.ProduitClient;
import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.domain.EvenementTraite;
import com.guideme.ms5airecommendations.messaging.EvenementMs2;
import com.guideme.ms5airecommendations.messaging.ProduitPublieEvent;
import com.guideme.ms5airecommendations.repository.EvenementTraiteRepository;
import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Objects;

/**
 * Traite les evenements de MS2 : seules les publications (produit ou offre) notifient les touristes.
 * L'evenement ne contient ni description ni destination : MS5 les demande a MS2 par OpenFeign.
 */
@Service
public class EvenementCatalogueService {

    private static final Logger log = LoggerFactory.getLogger(EvenementCatalogueService.class);

    private final ProduitClient catalogue;
    private final NotificationOffreService notifications;
    private final EvenementTraiteRepository traites;

    public EvenementCatalogueService(ProduitClient catalogue, NotificationOffreService notifications,
                                     EvenementTraiteRepository traites) {
        this.catalogue = catalogue;
        this.notifications = notifications;
        this.traites = traites;
    }

    public void traiter(EvenementMs2 evenement) {
        boolean offre = "OFFER_PUBLISHED".equals(evenement.eventType());
        if (!offre && !"PRODUCT_PUBLISHED".equals(evenement.eventType())) {
            return;
        }
        if (evenement.eventId() == null || evenement.resourceId() == null || traites.existsById(evenement.eventId())) {
            return;
        }
        notifications.notifier(offre ? detailsOffre(evenement) : detailsProduit(evenement),
                offre ? "OFFER" : "PRODUCT");
        traites.save(new EvenementTraite(evenement.eventId()));
    }

    private ProduitPublieEvent detailsProduit(EvenementMs2 e) {
        try {
            ProduitDto p = catalogue.produit(e.resourceId());
            return new ProduitPublieEvent(e.resourceId(), p.titre(), p.description(), p.categorie(),
                    p.sousCategorie(), p.destination());
        } catch (FeignException erreur) {
            return titreSeul(e, erreur);
        }
    }

    private ProduitPublieEvent detailsOffre(EvenementMs2 e) {
        try {
            OffreDto o = catalogue.offre(e.resourceId());
            List<ProduitDto> contenu = o.produits() == null ? List.of() : o.produits();
            StringBuilder texte = new StringBuilder(Objects.toString(o.description(), ""));
            contenu.forEach(p -> texte.append(' ').append(Objects.toString(p.titre(), ""))
                    .append(' ').append(Objects.toString(p.description(), "")));
            String destination = contenu.stream().map(ProduitDto::destination).filter(Objects::nonNull)
                    .findFirst().orElse(null);
            return new ProduitPublieEvent(e.resourceId(), o.titre(), texte.toString(), null, null, destination);
        } catch (FeignException erreur) {
            return titreSeul(e, erreur);
        }
    }

    /** MS2 injoignable : on notifie quand meme d'apres le titre, plutot que de perdre l'evenement. */
    private ProduitPublieEvent titreSeul(EvenementMs2 e, FeignException erreur) {
        log.warn("Details de {} {} indisponibles : {}", e.resourceType(), e.resourceId(), erreur.getMessage());
        return new ProduitPublieEvent(e.resourceId(), e.resourceTitle(), null, e.category(), null, null);
    }
}
