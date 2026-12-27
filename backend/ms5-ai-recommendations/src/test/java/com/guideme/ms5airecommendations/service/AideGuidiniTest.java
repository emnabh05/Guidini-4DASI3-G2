package com.guideme.ms5airecommendations.service;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class AideGuidiniTest {

    private static boolean repond(String message, String extrait) {
        return AideGuidini.repondre(message).map(r -> r.contains(extrait)).orElse(false);
    }

    @Test
    void salutationsEtQuestionsSurGuidini() {
        assertTrue(repond("Bonjour !", "assistant Guidini"));
        assertTrue(repond("Salut, ça va ?", "Très bien"));
        assertTrue(repond("merci beaucoup", "Avec plaisir"));
        assertTrue(repond("C'est quoi Guidini ?", "plateforme touristique"));
        assertTrue(repond("comment annuler une réservation", "Annuler"));
        assertTrue(repond("Quels sont les moyens de paiement ?", "PayPal"));
        assertTrue(repond("comment réserver ?", "Réserver"));
    }

    @Test
    void uneRechercheResteUneRecherche() {
        assertFalse(AideGuidini.repondre("bonjour, je veux une sortie dans le désert").isPresent());
        assertFalse(AideGuidini.repondre("je veux réserver une balade pour 2 personnes").isPresent());
        assertFalse(AideGuidini.repondre("une plongée à Tabarka à moins de 100 DT ?").isPresent());
    }
}
