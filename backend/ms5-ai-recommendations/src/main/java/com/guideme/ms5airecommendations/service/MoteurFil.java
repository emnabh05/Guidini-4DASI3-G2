package com.guideme.ms5airecommendations.service;

import com.guideme.ms5airecommendations.client.ProduitDto;
import com.guideme.ms5airecommendations.domain.CentreInteret;
import com.guideme.ms5airecommendations.domain.Interaction;
import com.guideme.ms5airecommendations.domain.LigneRecommandation;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;

/**
 * Fil personnalise : le score de chaque theme vient des interets choisis et des actions,
 * les actions anciennes comptant de moins en moins. Une place sur cinq reste une decouverte.
 */
@Component
public class MoteurFil {

    static final double POIDS_INTERET_CHOISI = 5;
    static final double DEMI_VIE_JOURS = 7;
    private static final int UNE_DECOUVERTE_SUR = 5;
    /** Points ajoutes au classement d'un produit en promotion, parmi ceux qui interessent le touriste. */
    private static final int BONUS_PROMO = 20;

    /** Codes des centres d'interet dont un mot-cle apparait dans le texte. */
    public Set<String> themesDuTexte(String texte, List<CentreInteret> centres) {
        Set<String> themes = new LinkedHashSet<>();
        for (CentreInteret centre : centres) {
            if (centre.getMotsCles().stream().anyMatch(mot -> MoteurRecommandation.contientMot(texte, mot))) {
                themes.add(centre.getCode());
            }
        }
        return themes;
    }

    public Set<String> themesDuProduit(ProduitDto p, List<CentreInteret> centres) {
        return themesDuTexte(String.join(" ", Objects.toString(p.titre(), ""),
                Objects.toString(p.sousCategorie(), ""), Objects.toString(p.description(), "")), centres);
    }

    /** Seuls les themes qui interessent le touriste apparaissent, du plus fort au plus faible. */
    public Map<String, Double> scores(Set<String> choisis, List<Interaction> interactions,
            LocalDateTime maintenant) {
        Map<String, Double> cumul = new TreeMap<>();
        choisis.forEach(theme -> cumul.merge(theme, POIDS_INTERET_CHOISI, Double::sum));
        for (Interaction action : interactions) {
            double jours = Math.max(0, Duration.between(action.getDateAction(), maintenant).toSeconds() / 86400.0);
            double poids = action.getTypeAction().poids() * Math.pow(0.5, jours / DEMI_VIE_JOURS);
            cumul.merge(action.getTheme(), poids, Double::sum);
        }
        Map<String, Double> tries = new LinkedHashMap<>();
        cumul.entrySet().stream()
                .sorted(Map.Entry.<String, Double>comparingByValue().reversed())
                .forEach(e -> tries.put(e.getKey(), e.getValue()));
        return tries;
    }

    public List<LigneRecommandation> composer(List<ProduitDto> produits, List<CentreInteret> centres,
            Map<String, Double> scores, int limite, Random hasard) {
        return composer(produits, centres, scores, Map.of(), limite, hasard);
    }

    public List<LigneRecommandation> composer(List<ProduitDto> produits, List<CentreInteret> centres,
            Map<String, Double> scores, Map<Long, Integer> remises, int limite, Random hasard) {
        // Melange avant le tri stable : a score egal, l'ordre change d'un appel a l'autre.
        List<ProduitDto> melanges = new ArrayList<>(produits);
        Collections.shuffle(melanges, hasard);

        double maximum = scores.values().stream().mapToDouble(Double::doubleValue).max().orElse(0);
        List<LigneRecommandation> proches = new ArrayList<>();
        List<LigneRecommandation> autres = new ArrayList<>();
        for (ProduitDto p : melanges) {
            String meilleur = themesDuProduit(p, centres).stream()
                    .filter(scores::containsKey)
                    .max(Comparator.comparing(scores::get))
                    .orElse(null);
            if (meilleur == null || maximum <= 0) {
                autres.add(ligne(p, 0, avecPromo("Découverte", p, remises)));
            } else {
                int score = (int) Math.round(100 * scores.get(meilleur) / maximum);
                proches.add(ligne(p, score, avecPromo("Selon votre intérêt : " + meilleur, p, remises)));
            }
        }
        proches.sort(Comparator.<LigneRecommandation>comparingInt(
                l -> l.score() + (remises.containsKey(l.idProduit()) ? BONUS_PROMO : 0)).reversed());

        int reservees = Math.min(limite / UNE_DECOUVERTE_SUR, autres.size());
        int personnalisees = Math.min(limite - reservees, proches.size());
        List<LigneRecommandation> fil = new ArrayList<>(proches.subList(0, personnalisees));
        List<LigneRecommandation> complement = new ArrayList<>(autres);
        complement.addAll(proches.subList(personnalisees, proches.size()));
        int manquantes = Math.min(limite - personnalisees, complement.size());
        for (int i = 0; i < manquantes; i++) {
            // Les decouvertes sont intercalees aux positions 5, 10, 15...
            int position = Math.min(fil.size(), UNE_DECOUVERTE_SUR * (i + 1) - 1);
            fil.add(position, complement.get(i));
        }
        return fil;
    }

    private static String avecPromo(String raison, ProduitDto p, Map<Long, Integer> remises) {
        Integer remise = remises.get(p.idProduit());
        if (remise == null) {
            return raison;
        }
        String promo = raison + " ; Promo -" + remise + " %";
        if (p.prixAdulte() == null) {
            return promo;
        }
        BigDecimal reduit = p.prixAdulte().multiply(BigDecimal.valueOf(100 - remise)).movePointLeft(2);
        return promo + " : " + reduit.stripTrailingZeros().toPlainString() + " DT au lieu de "
                + p.prixAdulte().stripTrailingZeros().toPlainString();
    }

    private static LigneRecommandation ligne(ProduitDto p, int score, String raison) {
        return new LigneRecommandation(p.idProduit(), p.titre(), p.destination(), p.categorie(),
                p.prixAdulte(), score, raison);
    }
}
