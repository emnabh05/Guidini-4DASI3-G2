package com.guideme.ms5airecommendations.domain;

import java.util.List;

/** Centres d'interet proposes au touriste, avec les mots qui les signalent dans un texte. */
public enum Theme {
    DESERT("désert", "dune", "sahara", "bivouac", "chameau", "dromadaire", "oasis", "quad"),
    PLAGE("plage", "mer", "plongée", "nautique", "bateau", "snorkeling", "kayak", "voile", "île"),
    CULTURE("culture", "culturel", "musée", "médina", "histoire", "archéologie", "patrimoine", "souk",
            "artisanat", "ruine", "amphithéâtre"),
    AVENTURE("aventure", "randonnée", "escalade", "trek", "quad", "parapente", "bivouac"),
    NATURE("nature", "forêt", "montagne", "randonnée", "parc", "lac", "cascade", "oasis"),
    GASTRONOMIE("gastronomie", "gastronomique", "cuisine", "culinaire", "dégustation", "repas"),
    BIEN_ETRE("bien-être", "spa", "hammam", "thalasso", "détente", "yoga");

    private final List<String> motsCles;

    Theme(String... motsCles) {
        this.motsCles = List.of(motsCles);
    }

    public List<String> motsCles() {
        return motsCles;
    }
}
