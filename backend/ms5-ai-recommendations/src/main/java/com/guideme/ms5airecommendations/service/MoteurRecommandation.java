package com.guideme.ms5airecommendations.service;

import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.domain.LigneRecommandation;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Moteur a base de contenu : filtres stricts (categorie, budget, accessibilite),
 * puis score sur 100 calcule sur les seuls criteres renseignes.
 */
@Component
public class MoteurRecommandation {

    private static final int POIDS_DESTINATION = 40;
    private static final int POIDS_PREFERENCES = 40;
    private static final int POIDS_LANGUE = 10;
    private static final int POIDS_BUDGET = 10;

    public List<LigneRecommandation> recommander(List<ProduitDto> produits, Criteres criteres, int limite) {
        return produits.stream()
                .filter(p -> respecte(p, criteres))
                .map(p -> noter(p, criteres))
                .sorted(Comparator.comparingInt(LigneRecommandation::score).reversed()
                        .thenComparing(LigneRecommandation::prix, Comparator.nullsLast(Comparator.naturalOrder()))
                        .thenComparing(LigneRecommandation::idProduit))
                .limit(limite)
                .toList();
    }

    private boolean respecte(ProduitDto p, Criteres c) {
        if (c.categorie() != null && !c.categorie().equalsIgnoreCase(p.categorie())) {
            return false;
        }
        if (c.budgetMax() != null && (p.prixAdulte() == null || p.prixAdulte().compareTo(c.budgetMax()) > 0)) {
            return false;
        }
        return !c.accessiblePMR() || Boolean.TRUE.equals(p.accessiblePMR());
    }

    private LigneRecommandation noter(ProduitDto p, Criteres c) {
        double obtenu = 0;
        int possible = 0;
        List<String> raisons = new ArrayList<>();

        if (c.destination() != null) {
            possible += POIDS_DESTINATION;
            if (contientMot(p.destination(), c.destination())) {
                obtenu += POIDS_DESTINATION;
                raisons.add("Destination : " + p.destination());
            }
        }
        if (!c.preferences().isEmpty()) {
            possible += POIDS_PREFERENCES;
            String texte = String.join(" ", valeur(p.titre()), valeur(p.sousCategorie()),
                    valeur(p.description()), valeur(p.destination()));
            List<String> trouvees = c.preferences().stream().filter(mot -> contientMot(texte, mot)).toList();
            if (!trouvees.isEmpty()) {
                obtenu += (double) POIDS_PREFERENCES * trouvees.size() / c.preferences().size();
                raisons.add("Correspond a vos centres d'interet : " + String.join(", ", trouvees));
            }
        }
        if (c.langue() != null) {
            possible += POIDS_LANGUE;
            if (contientMot(p.langues(), c.langue())) {
                obtenu += POIDS_LANGUE;
                raisons.add("Disponible en " + c.langue());
            }
        }
        if (c.budgetMax() != null && c.budgetMax().signum() > 0) {
            possible += POIDS_BUDGET;
            // Plus le prix est bas par rapport au budget, plus le bonus est fort.
            double marge = BigDecimal.ONE
                    .subtract(p.prixAdulte().divide(c.budgetMax(), 4, RoundingMode.HALF_UP))
                    .doubleValue();
            obtenu += POIDS_BUDGET * (0.5 + marge / 2);
            raisons.add("Dans votre budget");
        }

        int score = possible == 0 ? 0 : (int) Math.round(100 * obtenu / possible);
        return new LigneRecommandation(p.idProduit(), p.titre(), p.destination(), p.categorie(),
                p.prixAdulte(), score, String.join(" ; ", raisons));
    }

    /** Recherche d'un mot entier, sans tenir compte de la casse ni des accents. */
    static boolean contientMot(String texte, String mot) {
        if (texte == null) {
            return false;
        }
        String motif = "(?<![\\p{L}\\p{N}])" + Pattern.quote(normaliser(mot)) + "s?(?![\\p{L}\\p{N}])";
        return Pattern.compile(motif).matcher(normaliser(texte)).find();
    }

    private static String normaliser(String texte) {
        return Normalizer.normalize(texte, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT)
                .trim();
    }

    private static String valeur(String texte) {
        return texte == null ? "" : texte;
    }
}
