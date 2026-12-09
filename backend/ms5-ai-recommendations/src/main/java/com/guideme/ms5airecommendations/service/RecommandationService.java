package com.guideme.ms5airecommendations.service;

import com.guideme.ms5airecommendations.client.ProduitClient;
import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.client.ProfilTouristeClient;
import com.guideme.ms5airecommendations.client.ProfilTouristeDto;
import com.guideme.ms5airecommendations.domain.LigneRecommandation;
import com.guideme.ms5airecommendations.domain.Recommandation;
import com.guideme.ms5airecommendations.exception.RessourceIntrouvableException;
import com.guideme.ms5airecommendations.exception.ServiceIndisponibleException;
import com.guideme.ms5airecommendations.repository.RecommandationRepository;
import com.guideme.ms5airecommendations.web.DemandeRecommandation;
import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.Arrays;
import java.util.List;

@Service
public class RecommandationService {

    private static final Logger LOG = LoggerFactory.getLogger(RecommandationService.class);
    private static final int LIMITE_PAR_DEFAUT = 5;

    private final ProduitClient produits;
    private final ProfilTouristeClient profils;
    private final MoteurRecommandation moteur;
    private final RecommandationRepository repository;

    public RecommandationService(ProduitClient produits, ProfilTouristeClient profils,
            MoteurRecommandation moteur, RecommandationRepository repository) {
        this.produits = produits;
        this.profils = profils;
        this.moteur = moteur;
        this.repository = repository;
    }

    // Pas de transaction ici : les appels reseau ne doivent pas garder une connexion ouverte.
    public Recommandation generer(DemandeRecommandation demande) {
        ProfilTouristeDto profil = profil(demande.idTouriste());
        List<String> preferences = decouper(demande.preferences());
        if (preferences.isEmpty() && profil != null) {
            preferences = decouper(profil.preferences());
        }
        Criteres criteres = new Criteres(
                texte(demande.destination()),
                demande.categorie() == null ? null : demande.categorie().name(),
                demande.budgetMax(),
                preferences,
                profil == null ? null : texte(profil.langue()),
                Boolean.TRUE.equals(demande.accessiblePMR()));

        int limite = demande.limite() == null ? LIMITE_PAR_DEFAUT : demande.limite();
        List<LigneRecommandation> resultats = moteur.recommander(catalogue(), criteres, limite);

        return repository.save(new Recommandation(demande.idTouriste(), criteres.destination(),
                criteres.categorie(), criteres.budgetMax(),
                preferences.isEmpty() ? null : String.join(", ", preferences), resultats));
    }

    public List<Recommandation> historique(Long idTouriste) {
        return repository.findByIdTouristeOrderByDateGenerationDescIdDesc(idTouriste);
    }

    public Recommandation consulter(Long id) {
        return repository.findById(id).orElseThrow(
                () -> new RessourceIntrouvableException("Recommandation introuvable : " + id));
    }

    public void supprimer(Long id) {
        repository.delete(consulter(id));
    }

    private List<ProduitDto> catalogue() {
        try {
            return produits.produitsPublies();
        } catch (FeignException e) {
            LOG.warn("MS2 injoignable : {}", e.getMessage());
            throw new ServiceIndisponibleException("Le catalogue des produits (MS2) est indisponible.");
        }
    }

    /** Le profil est un bonus : son absence ne bloque pas la recommandation. */
    private ProfilTouristeDto profil(Long idTouriste) {
        try {
            return profils.profil(idTouriste);
        } catch (FeignException e) {
            LOG.info("Profil MS1 non utilise pour le touriste {} : {}", idTouriste, e.getMessage());
            return null;
        }
    }

    private static List<String> decouper(String preferences) {
        if (preferences == null) {
            return List.of();
        }
        return Arrays.stream(preferences.split("[,;/\\n]+"))
                .map(String::trim)
                .filter(mot -> !mot.isEmpty())
                .distinct()
                .toList();
    }

    private static String texte(String valeur) {
        return valeur == null || valeur.isBlank() ? null : valeur.trim();
    }
}
