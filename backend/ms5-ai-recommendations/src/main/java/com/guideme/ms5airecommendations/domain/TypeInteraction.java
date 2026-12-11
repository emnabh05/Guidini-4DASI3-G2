package com.guideme.ms5airecommendations.domain;

/** Actions du touriste : plus elles engagent, plus elles pesent. */
public enum TypeInteraction {
    VUE(1),
    RECHERCHE(2),
    JAIME(3),
    COMMENTAIRE(4);

    private final int poids;

    TypeInteraction(int poids) {
        this.poids = poids;
    }

    public int poids() {
        return poids;
    }
}
