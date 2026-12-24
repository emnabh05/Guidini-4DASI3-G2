package com.guideme.ms5airecommendations.service;

import com.guideme.ms5airecommendations.client.ProduitClient;
import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.client.ProfilTouristeClient;
import com.guideme.ms5airecommendations.domain.*;
import com.guideme.ms5airecommendations.exception.RessourceIntrouvableException;
import com.guideme.ms5airecommendations.exception.ServiceIndisponibleException;
import com.guideme.ms5airecommendations.repository.InteractionRepository;
import com.guideme.ms5airecommendations.repository.InteretsTouristeRepository;
import com.guideme.ms5airecommendations.repository.RecommandationRepository;
import com.guideme.ms5airecommendations.web.DemandeInteraction;
import com.guideme.ms5airecommendations.web.ProfilInterets;
import feign.FeignException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.Collectors;

@Service
public class FilService {

    private final ProduitClient produits;
    private final ProfilTouristeClient profils;
    private final MoteurFil moteur;
    private final CentreInteretService centres;
    private final InteretsTouristeRepository interets;
    private final InteractionRepository interactions;
    private final RecommandationRepository recommandations;
    private final PromotionService promotions;

    public FilService(ProduitClient produits, ProfilTouristeClient profils, MoteurFil moteur,
            CentreInteretService centres, InteretsTouristeRepository interets, InteractionRepository interactions,
            RecommandationRepository recommandations,
            PromotionService promotions) {
        this.produits = produits;
        this.profils = profils;
        this.moteur = moteur;
        this.centres = centres;
        this.interets = interets;
        this.interactions = interactions;
        this.recommandations = recommandations;
        this.promotions = promotions;
    }

    public ProfilInterets choisir(Long idTouriste, Set<String> themes) {
        verifier(themes);
        interets.save(new InteretsTouriste(idTouriste, themes));
        return profil(idTouriste);
    }

    public ProfilInterets profil(Long idTouriste) {
        Set<String> choisis = choisis(idTouriste);
        return new ProfilInterets(choisis, scores(idTouriste, choisis));
    }

    /** Renvoie les themes retenus ; la liste est vide si l'action ne correspond a aucun theme. */
    public Set<String> enregistrer(Long idTouriste, DemandeInteraction demande) {
        List<CentreInteret> connus = centres.lister();
        Set<String> themes = new LinkedHashSet<>();
        if (demande.theme() != null) {
            verifier(Set.of(demande.theme()));
            themes.add(demande.theme());
        }
        if (demande.texte() != null) {
            themes.addAll(moteur.themesDuTexte(demande.texte(), connus));
        }
        if (demande.idProduit() != null) {
            ProduitDto produit = catalogue().stream()
                    .filter(p -> demande.idProduit().equals(p.idProduit()))
                    .findFirst()
                    .orElseThrow(() -> new RessourceIntrouvableException(
                            "Produit introuvable : " + demande.idProduit()));
            themes.addAll(moteur.themesDuProduit(produit, connus));
        }
        LocalDateTime maintenant = LocalDateTime.now();
        interactions.saveAll(themes.stream()
                .map(theme -> new Interaction(idTouriste, demande.type(), theme, maintenant))
                .toList());
        return themes;
    }

    /** Compose le fil et le garde dans l'historique des recommandations. */
    public Recommandation generer(Long idTouriste, int limite) {
        Map<String, Double> scores = scores(idTouriste, choisis(idTouriste));
        List<LigneRecommandation> fil = moteur.composer(catalogue(), centres.lister(), scores,
                promotions.remisesEnCours(), limite, new Random());
        String themes = scores.keySet().stream().collect(Collectors.joining(", "));
        return recommandations.save(new Recommandation(idTouriste, null, null, null,
                themes.isEmpty() ? null : themes, fil));
    }

    private void verifier(Set<String> themes) {
        Set<String> inconnus = new TreeSet<>(themes);
        centres.lister().forEach(centre -> inconnus.remove(centre.getCode()));
        if (!inconnus.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Centre d'intérêt inconnu : " + String.join(", ", inconnus));
        }
    }

    private Map<String, Double> scores(Long idTouriste, Set<String> choisis) {
        return moteur.scores(choisis, interactions.findByIdTouriste(idTouriste), LocalDateTime.now());
    }

    /** A defaut de choix enregistre dans MS5, on lit les preferences du profil MS1. */
    private Set<String> choisis(Long idTouriste) {
        return interets.findById(idTouriste)
                .map(InteretsTouriste::getThemes)
                .orElseGet(() -> {
                    try {
                        return moteur.themesDuTexte(profils.profil(idTouriste).preferences(), centres.lister());
                    } catch (FeignException e) {
                        return Set.of();
                    }
                });
    }

    private List<ProduitDto> catalogue() {
        try {
            return produits.produitsPublies();
        } catch (FeignException e) {
            throw new ServiceIndisponibleException("Le catalogue des produits (MS2) est indisponible.");
        }
    }
}
