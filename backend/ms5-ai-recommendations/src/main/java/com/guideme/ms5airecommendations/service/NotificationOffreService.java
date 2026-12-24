package com.guideme.ms5airecommendations.service;

import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.domain.CentreInteret;
import com.guideme.ms5airecommendations.domain.InteretsTouriste;
import com.guideme.ms5airecommendations.messaging.EmetteurNotifications;
import com.guideme.ms5airecommendations.messaging.NotificationOffreEvent;
import com.guideme.ms5airecommendations.messaging.ProduitPublieEvent;
import com.guideme.ms5airecommendations.repository.CentreInteretRepository;
import com.guideme.ms5airecommendations.repository.InteretsTouristeRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Pour chaque nouveau produit publie : trouve ses themes, puis les touristes ayant choisi l'un de ces
 * themes. Un touriste concerne par plusieurs themes ne recoit qu'une seule notification.
 */
@Service
public class NotificationOffreService {

    private static final Logger log = LoggerFactory.getLogger(NotificationOffreService.class);

    private final MoteurFil moteur;
    private final CentreInteretRepository centres;
    private final InteretsTouristeRepository interets;
    private final ObjectProvider<EmetteurNotifications> emetteurs;

    public NotificationOffreService(MoteurFil moteur, CentreInteretRepository centres,
                                    InteretsTouristeRepository interets, ObjectProvider<EmetteurNotifications> emetteurs) {
        this.moteur = moteur;
        this.centres = centres;
        this.interets = interets;
        this.emetteurs = emetteurs;
    }

    @Transactional(readOnly = true)
    public List<NotificationOffreEvent> notifier(ProduitPublieEvent produit) {
        return notifier(produit, "PRODUCT");
    }

    /** typeRessource : PRODUCT ou OFFER, les deux ayant leur propre numerotation chez MS2. */
    @Transactional(readOnly = true)
    public List<NotificationOffreEvent> notifier(ProduitPublieEvent produit, String typeRessource) {
        return diffuser(produit, typeRessource, "Nouvelle offre « " + produit.titre() + " »");
    }

    /** Une remise sur un produit interesse les memes touristes qu'une nouveaute. */
    @Transactional(readOnly = true)
    public List<NotificationOffreEvent> notifierPromotion(ProduitPublieEvent produit, int pourcentage) {
        return diffuser(produit, "PROMOTION", "Promo -" + pourcentage + " % sur « " + produit.titre() + " »");
    }

    private List<NotificationOffreEvent> diffuser(ProduitPublieEvent produit, String typeRessource, String annonce) {
        List<CentreInteret> tousLesCentres = centres.findAll();
        ProduitDto dto = new ProduitDto(produit.idProduit(), produit.titre(), produit.description(), produit.categorie(),
                produit.sousCategorie(), produit.destination(), null, null, null);
        Set<String> themes = moteur.themesDuProduit(dto, tousLesCentres);
        Map<String, String> libelles = new HashMap<>();
        tousLesCentres.forEach(c -> libelles.put(c.getCode(), c.getLibelle()));

        Map<Long, NotificationOffreEvent> parTouriste = new LinkedHashMap<>();
        for (String theme : themes) {
            for (InteretsTouriste profil : interets.findByThemesContaining(theme)) {
                parTouriste.computeIfAbsent(profil.getIdTouriste(), id -> new NotificationOffreEvent(id,
                        typeRessource, produit.idProduit(), produit.titre(), produit.destination(), theme,
                        annonce
                                + (produit.destination() == null ? "" : " à " + produit.destination())
                                + " : elle correspond à votre intérêt « " + libelles.getOrDefault(theme, theme) + " »."));
            }
        }
        List<NotificationOffreEvent> notifications = List.copyOf(parTouriste.values());
        emetteurs.orderedStream().forEach(sortie -> notifications.forEach(sortie::emettre));
        log.info("Produit {} : {} theme(s), {} notification(s)", produit.idProduit(), themes.size(), notifications.size());
        return notifications;
    }
}
