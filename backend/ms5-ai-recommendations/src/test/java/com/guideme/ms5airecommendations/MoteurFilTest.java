package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.domain.*;
import com.guideme.ms5airecommendations.service.CentresParDefaut;
import com.guideme.ms5airecommendations.service.MoteurFil;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.*;
import java.util.stream.LongStream;

import static org.junit.jupiter.api.Assertions.*;

class MoteurFilTest {

    private final MoteurFil moteur = new MoteurFil();
    private final LocalDateTime maintenant = LocalDateTime.of(2026, 12, 7, 12, 0);

    private static ProduitDto produit(long id, String titre) {
        return new ProduitDto(id, titre, null, "ACTIVITE", null, null, null, null, null);
    }

    private static List<ProduitDto> serie(long de, long a, String titre) {
        return LongStream.rangeClosed(de, a).mapToObj(id -> produit(id, titre)).toList();
    }

    @Test
    void uneActionRecenteDepasseUneAncienne() {
        List<Interaction> actions = List.of(
                new Interaction(1L, TypeInteraction.COMMENTAIRE, "PLAGE", maintenant.minusDays(30)),
                new Interaction(1L, TypeInteraction.VUE, "CULTURE", maintenant));

        Map<String, Double> scores = moteur.scores(Set.of(), actions, maintenant);

        assertEquals("CULTURE", scores.keySet().iterator().next());
    }

    @Test
    void lesActionsFontPasserUnThemeDevantLInteretChoisi() {
        List<Interaction> actions = List.of(
                new Interaction(1L, TypeInteraction.JAIME, "PLAGE", maintenant),
                new Interaction(1L, TypeInteraction.COMMENTAIRE, "PLAGE", maintenant));

        Map<String, Double> scores = moteur.scores(Set.of("DESERT"), actions, maintenant);

        assertEquals(List.of("PLAGE", "DESERT"), List.copyOf(scores.keySet()));
    }

    @Test
    void sansInteretLeFilEstAleatoire() {
        List<ProduitDto> catalogue = serie(1, 20, "Visite");

        List<LigneRecommandation> premier = moteur.composer(catalogue, CentresParDefaut.liste(), Map.of(), 10, new Random(1));
        List<LigneRecommandation> second = moteur.composer(catalogue, CentresParDefaut.liste(), Map.of(), 10, new Random(2));

        assertEquals(10, premier.size());
        assertTrue(premier.stream().allMatch(l -> l.raisons().equals("Découverte")));
        assertNotEquals(premier, second);
    }

    @Test
    void gardeUnePlaceSurCinqPourLaDecouverte() {
        List<ProduitDto> catalogue = new ArrayList<>(serie(1, 12, "Bivouac"));
        catalogue.addAll(serie(13, 20, "Visite du musée"));

        List<LigneRecommandation> fil = moteur.composer(catalogue, CentresParDefaut.liste(), Map.of("DESERT", 5.0), 10, new Random(1));

        assertEquals(10, fil.size());
        assertEquals(8, fil.stream().filter(l -> l.score() == 100).count());
        assertEquals("Découverte", fil.get(4).raisons());
        assertEquals("Découverte", fil.get(9).raisons());
    }
}
