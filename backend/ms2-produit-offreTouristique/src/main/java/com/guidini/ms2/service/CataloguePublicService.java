package com.guidini.ms2.service;

import com.guidini.ms2.domain.*;
import com.guidini.ms2.repository.*;
import com.guidini.ms2.web.dto.*;
import jakarta.persistence.criteria.*;
import java.time.LocalDate;
import java.util.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class CataloguePublicService {
    private final ProduitRepository produits;
    private final OffreProduitRepository offres;
    public CataloguePublicService(ProduitRepository produits, OffreProduitRepository offres) {
        this.produits = produits;
        this.offres = offres;
    }

    public static Specification<OffreProduit> offresVisibles() {
        return (r, query, cb) -> {
            var nonPublie = query.subquery(Long.class);
            var offre = nonPublie.correlate(r);
            var produit = offre.join("produits");
            nonPublie.select(cb.literal(1L)).where(cb.notEqual(produit.get("statut"), StatutPublication.PUBLIEE));
            LocalDate aujourdHui = LocalDate.now();
            return cb.and(cb.equal(r.get("statut"), StatutPublication.PUBLIEE),
                    cb.lessThanOrEqualTo(r.get("dateDebut"), aujourdHui),
                    cb.greaterThanOrEqualTo(r.get("dateFin"), aujourdHui),
                    cb.isNotEmpty(r.get("produits")), cb.not(cb.exists(nonPublie)));
        };
    }

    public PagePublique<ProduitPublic> produits(RechercheCatalogue f) {
        var page = f.pagination(false);
        Specification<Produit> specification = (r, query, cb) -> {
            List<Predicate> p = new ArrayList<>();
            p.add(cb.equal(r.get("statut"), StatutPublication.PUBLIEE));
            if (present(f.q())) p.add(cb.or(contient(cb, r.get("titre"), f.q()), contient(cb, r.get("destination"), f.q())));
            criteresProduit(p, r, cb, f);
            bornes(p, cb, r.get("prixAdulte"), f.prixMin(), f.prixMax());
            if (f.sort() != null && f.sort().startsWith("duree,") && query.getResultType() != Long.class) {
                var duree = duree(r, cb);
                query.orderBy(f.sort().toLowerCase(Locale.ROOT).endsWith("desc") ? cb.desc(duree) : cb.asc(duree), cb.asc(r.get("idProduit")));
            }
            return cb.and(p.toArray(Predicate[]::new));
        };
        return PagePublique.de(produits.findAll(specification, page).map(ProduitPublic::de));
    }

    public PagePublique<OffreProduitPublic> offres(RechercheCatalogue f) {
        var page = f.pagination(true);
        Specification<OffreProduit> filtres = (r, query, cb) -> {
            List<Predicate> p = new ArrayList<>();
            if (present(f.q())) p.add(contient(cb, r.get("titre"), f.q()));
            bornes(p, cb, r.get("prixGlobal"), f.prixMin(), f.prixMax());
            if (present(f.destination()) || present(f.sousCategorie()) || f.categorie() != null
                    || f.dureeMin() != null || f.dureeMax() != null) {
                var sous = query.subquery(Long.class);
                var produit = sous.correlate(r).join("produits");
                List<Predicate> conditions = new ArrayList<>();
                criteresProduit(conditions, produit, cb, f);
                sous.select(cb.literal(1L)).where(conditions.toArray(Predicate[]::new));
                p.add(cb.exists(sous));
            }
            return cb.and(p.toArray(Predicate[]::new));
        };
        return PagePublique.de(offres.findAll(offresVisibles().and(filtres), page).map(OffreProduitPublic::de));
    }

    private static void criteresProduit(List<Predicate> p, From<?, ?> r, CriteriaBuilder cb, RechercheCatalogue f) {
        if (present(f.destination())) p.add(contient(cb, r.get("destination"), f.destination()));
        if (present(f.sousCategorie())) p.add(cb.equal(cb.lower(r.get("sousCategorie")), f.sousCategorie().trim().toLowerCase(Locale.ROOT)));
        if (f.categorie() != null) p.add(cb.equal(r.get("categorie"), f.categorie()));
        bornes(p, cb, duree(r, cb), f.dureeMin(), f.dureeMax());
    }
    private static Expression<Integer> duree(From<?, ?> r, CriteriaBuilder cb) {
        return cb.<Integer>selectCase()
                .when(cb.equal(r.get("categorie"), CategorieProduit.CIRCUIT), cb.prod(r.<Integer>get("dureeJours"), 1440))
                .otherwise(r.<Integer>get("dureeMinutes"));
    }
    private static <T extends Comparable<? super T>> void bornes(List<Predicate> p, CriteriaBuilder cb,
            Expression<T> champ, T min, T max) {
        if (min != null) p.add(cb.greaterThanOrEqualTo(champ, min));
        if (max != null) p.add(cb.lessThanOrEqualTo(champ, max));
    }
    private static boolean present(String s) { return s != null && !s.isBlank(); }
    private static Predicate contient(CriteriaBuilder cb, Expression<String> champ, String s) {
        String valeur = s.trim().toLowerCase(Locale.ROOT).replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return cb.like(cb.lower(champ), "%" + valeur + "%", '\\');
    }
}
