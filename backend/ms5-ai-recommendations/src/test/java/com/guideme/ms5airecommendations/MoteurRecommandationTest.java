package com.guideme.ms5airecommendations;

import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.domain.LigneRecommandation;
import com.guideme.ms5airecommendations.service.Criteres;
import com.guideme.ms5airecommendations.service.MoteurRecommandation;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

class MoteurRecommandationTest {

    private final MoteurRecommandation moteur = new MoteurRecommandation();

    private final ProduitDto desert = new ProduitDto(1L, "Bivouac dans le désert", "Nuit sous les étoiles",
            "CIRCUIT", "Aventure", "Douz", new BigDecimal("250"), "Français, Anglais", false);
    private final ProduitDto plage = new ProduitDto(2L, "Plongée à Tabarka", "Découverte de la mer",
            "ACTIVITE", "Nautique", "Tabarka", new BigDecimal("90"), "Français", true);
    private final ProduitDto commerce = new ProduitDto(3L, "Visite du commerce artisanal", "Souk",
            "ACTIVITE", "Culture", "Tunis", new BigDecimal("30"), "Arabe", true);

    @Test
    void classeDAbordLeProduitQuiCorrespondAuxCriteres() {
        Criteres criteres = new Criteres("douz", null, null, List.of("desert"), null, false);

        List<LigneRecommandation> resultats = moteur.recommander(List.of(plage, desert), criteres, 5);

        assertEquals(1L, resultats.get(0).idProduit());
        assertEquals(100, resultats.get(0).score());
        assertEquals(0, resultats.get(1).score());
    }

    @Test
    void appliqueLesFiltresStricts() {
        Criteres criteres = new Criteres(null, "ACTIVITE", new BigDecimal("100"), List.of(), null, true);

        List<LigneRecommandation> resultats = moteur.recommander(List.of(desert, plage, commerce), criteres, 5);

        assertEquals(List.of(3L, 2L), resultats.stream().map(LigneRecommandation::idProduit).toList());
    }

    @Test
    void neConfondPasUnMotAvecUnePartieDeMot() {
        Criteres criteres = new Criteres(null, null, null, List.of("mer"), null, false);

        List<LigneRecommandation> resultats = moteur.recommander(List.of(commerce, plage), criteres, 5);

        assertEquals(2L, resultats.get(0).idProduit());
        assertEquals(0, resultats.get(1).score());
    }

    @Test
    void respecteLaLimite() {
        Criteres criteres = new Criteres(null, null, null, List.of(), null, false);

        assertEquals(1, moteur.recommander(List.of(desert, plage), criteres, 1).size());
    }
}
