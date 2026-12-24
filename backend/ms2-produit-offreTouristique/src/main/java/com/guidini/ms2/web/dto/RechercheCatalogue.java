package com.guidini.ms2.web.dto;

import com.guidini.ms2.domain.CategorieProduit;
import java.math.BigDecimal;
import java.time.LocalDate;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.data.domain.*;

/**
 * Durees en minutes, y compris pour les circuits (jours * 1440).
 * {@code q} accepte plusieurs termes separes par « & » (l'un OU l'autre). {@code mots} est une liste de
 * mots-cles separes par des virgules cherches dans le titre ou la sous-categorie (themes du catalogue).
 * {@code voyageurs} garde les produits dont la capacite maximale suffit ; {@code date} ne concerne que les offres.
 */
public record RechercheCatalogue(String q, String destination, CategorieProduit categorie,
        String sousCategorie, BigDecimal prixMin, BigDecimal prixMax,
        Integer dureeMin, Integer dureeMax, Integer page, Integer size, String sort,
        String difficulte, String langue, Integer voyageurs, String mots,
        @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date) {
    public Pageable pagination(boolean offre) {
        intervalle(prixMin, prixMax);
        intervalle(dureeMin, dureeMax);
        if (voyageurs != null && voyageurs < 1) throw new IllegalArgumentException("voyageurs doit etre >= 1.");
        int numero = page == null ? 0 : page;
        int taille = size == null ? 20 : size;
        if (numero < 0 || taille < 1 || taille > 100)
            throw new IllegalArgumentException("page >= 0 et size entre 1 et 100 requis.");
        String[] tri = (sort == null ? "createdAt,desc" : sort).split(",", -1);
        if (tri.length != 2 || !(tri[1].equalsIgnoreCase("asc") || tri[1].equalsIgnoreCase("desc")))
            throw new IllegalArgumentException("Tri attendu : champ,asc ou champ,desc.");
        String champ = tri[0];
        if (!offre && champ.equals("duree")) return PageRequest.of(numero, taille);
        if (champ.equals("prix")) champ = offre ? "prixGlobal" : "prixAdulte";
        var autorises = offre ? java.util.Set.of("prixGlobal", "createdAt", "titre")
                : java.util.Set.of("prixAdulte", "dureeMinutes", "dureeJours", "createdAt", "titre");
        if (!autorises.contains(champ)) throw new IllegalArgumentException("Champ de tri non autorise.");
        return PageRequest.of(numero, taille, Sort.by(Sort.Direction.fromString(tri[1]), champ)
                .and(Sort.by(offre ? "idOffre" : "idProduit")));
    }
    private static void intervalle(Number min, Number max) {
        if ((min != null && min.doubleValue() < 0) || (max != null && max.doubleValue() < 0)
                || (min != null && max != null && new BigDecimal(min.toString()).compareTo(new BigDecimal(max.toString())) > 0))
            throw new IllegalArgumentException("Intervalle invalide : 0 <= minimum <= maximum requis.");
    }
}
