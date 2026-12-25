package com.guideme.ms5airecommendations.service;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import com.guideme.ms5airecommendations.client.ProduitClient;
import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.domain.Promotion;
import com.guideme.ms5airecommendations.exception.RessourceIntrouvableException;
import com.guideme.ms5airecommendations.exception.ServiceIndisponibleException;
import com.guideme.ms5airecommendations.messaging.ProduitPublieEvent;
import com.guideme.ms5airecommendations.repository.PromotionRepository;
import com.guideme.ms5airecommendations.web.DemandePromotion;

import feign.FeignException;

@Service
public class PromotionService {

    private final PromotionRepository repository;
    private final ProduitClient produits;
    private final NotificationOffreService notifications;

    public PromotionService(PromotionRepository repository, ProduitClient produits,
            NotificationOffreService notifications) {
        this.repository = repository;
        this.produits = produits;
        this.notifications = notifications;
    }

    public Promotion creer(DemandePromotion demande) {
        if (demande.dateFin().isBefore(demande.dateDebut())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "La date de fin precede la date de debut.");
        }
        ProduitDto produit = produit(demande.idProduit());
        Promotion promotion = repository.save(new Promotion(demande.idProduit(), demande.pourcentage(),
                demande.dateDebut(), demande.dateFin()));
        // Seule une promotion deja en cours est annoncee.
        LocalDate aujourdhui = LocalDate.now();
        if (!demande.dateDebut().isAfter(aujourdhui) && !demande.dateFin().isBefore(aujourdhui)) {
            notifications.notifierPromotion(new ProduitPublieEvent(demande.idProduit(), produit.titre(),
                    produit.description(), produit.categorie(), produit.sousCategorie(), produit.destination()),
                    demande.pourcentage());
        }
        return promotion;
    }

    public List<Promotion> enCours() {
        LocalDate aujourdhui = LocalDate.now();
        return repository.findByDateDebutLessThanEqualAndDateFinGreaterThanEqual(aujourdhui, aujourdhui);
    }

    /** Meilleure remise en cours pour chaque produit. */
    public Map<Long, Integer> remisesEnCours() {
        return enCours().stream()
                .collect(Collectors.toMap(Promotion::getIdProduit, Promotion::getPourcentage, Math::max));
    }

    public void supprimer(Long id) {
        repository.delete(repository.findById(id).orElseThrow(
                () -> new RessourceIntrouvableException("Promotion introuvable : " + id)));
    }

    private ProduitDto produit(Long id) {
        try {
            return produits.produit(id);
        } catch (FeignException.NotFound e) {
            throw new RessourceIntrouvableException("Produit introuvable : " + id);
        } catch (FeignException e) {
            throw new ServiceIndisponibleException("Le catalogue des produits (MS2) est indisponible.");
        }
    }
}
