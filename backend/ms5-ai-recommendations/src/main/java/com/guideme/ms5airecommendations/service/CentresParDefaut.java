package com.guideme.ms5airecommendations.service;

import com.guideme.ms5airecommendations.domain.CentreInteret;
import com.guideme.ms5airecommendations.repository.CentreInteretRepository;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;

import java.util.List;

/** Remplit la table des centres d'interet quand elle est vide. */
@Component
public class CentresParDefaut implements ApplicationRunner {

    private final CentreInteretRepository repository;

    public CentresParDefaut(CentreInteretRepository repository) {
        this.repository = repository;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (repository.count() == 0) {
            repository.saveAll(liste());
        }
    }

    public static List<CentreInteret> liste() {
        return List.of(
                centre("DESERT", "Désert", "désert", "dune", "sahara", "bivouac", "chameau", "dromadaire", "oasis",
                        "quad"),
                centre("PLAGE", "Plage et mer", "plage", "mer", "plongée", "nautique", "bateau", "snorkeling", "kayak",
                        "voile", "île"),
                centre("CULTURE", "Culture et histoire", "culture", "culturel", "musée", "médina", "histoire",
                        "archéologie", "patrimoine", "souk", "artisanat", "ruine", "amphithéâtre"),
                centre("AVENTURE", "Aventure", "aventure", "randonnée", "escalade", "trek", "quad", "parapente",
                        "bivouac"),
                centre("NATURE", "Nature", "nature", "forêt", "montagne", "randonnée", "parc", "lac", "cascade",
                        "oasis"),
                centre("GASTRONOMIE", "Gastronomie", "gastronomie", "gastronomique", "cuisine", "culinaire",
                        "dégustation", "repas"),
                centre("BIEN_ETRE", "Bien-être", "bien-être", "spa", "hammam", "thalasso", "détente", "yoga"));
    }

    private static CentreInteret centre(String code, String libelle, String... motsCles) {
        return new CentreInteret(code, libelle, List.of(motsCles));
    }
}
