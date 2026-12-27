package com.guidini.ms2.service;

import com.guidini.ms2.domain.*;
import com.guidini.ms2.exception.RessourceIntrouvableException;
import com.guidini.ms2.meteo.LieuMeteo;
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

    /** Destinations des produits publies, sans doublon. */
    public List<LieuMeteo> destinationsMeteo() {
        return sansDoublon(produits.findByStatut(StatutPublication.PUBLIEE).stream()
                .map(p -> new LieuMeteo(p.getDestination(), null, null)));
    }

    /** Lieux d'un produit publie : les villes traversees si son programme est visible, sinon sa destination. */
    public List<LieuMeteo> lieuxMeteo(Long id) {
        Produit p = produits.findById(id).filter(x -> x.getStatut() == StatutPublication.PUBLIEE)
                .orElseThrow(() -> new RessourceIntrouvableException("Produit introuvable"));
        if (!Boolean.FALSE.equals(p.getAfficherItineraire())) {
            var villes = sansDoublon(p.getEtapes().stream()
                    .sorted(Comparator.comparing(EtapeCircuit::getNumeroJour).thenComparing(EtapeCircuit::getOrdre))
                    .map(e -> new LieuMeteo(e.getLieu(), e.getLatitude(), e.getLongitude())));
            if (!villes.isEmpty()) return villes.stream().limit(6).toList();
        }
        return sansDoublon(java.util.stream.Stream.of(new LieuMeteo(p.getDestination(), p.getLatitude(), p.getLongitude())));
    }

    private static final java.util.regex.Pattern GOUVERNORAT =
            java.util.regex.Pattern.compile("gouvernorat\\s+(?:de\\s+la\\s+|de\\s+|du\\s+|d['’]\\s*)?([^,]+)", java.util.regex.Pattern.CASE_INSENSITIVE);

    /** Secours quand la destination est mal ecrite : la ville du gouvernorat cite dans l'adresse. */
    public List<LieuMeteo> gouvernoratMeteo(Long id) {
        return produits.findById(id).filter(x -> x.getStatut() == StatutPublication.PUBLIEE).map(Produit::getAdresse)
                .map(GOUVERNORAT::matcher).filter(java.util.regex.Matcher::find)
                .map(m -> List.of(new LieuMeteo(m.group(1).trim(), null, null))).orElse(List.of());
    }

    private static List<LieuMeteo> sansDoublon(java.util.stream.Stream<LieuMeteo> lieux) {
        Map<String, LieuMeteo> uniques = new LinkedHashMap<>();
        lieux.filter(l -> present(l.nom())).forEach(l -> uniques.putIfAbsent(l.nom().trim().toLowerCase(Locale.ROOT), l));
        return List.copyOf(uniques.values());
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
            termes(p, cb, f.q(), r.get("titre"), r.get("destination"));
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
            termes(p, cb, f.q(), r.get("titre"));
            bornes(p, cb, r.get("prixGlobal"), f.prixMin(), f.prixMax());
            if (f.date() != null) {
                p.add(cb.lessThanOrEqualTo(r.get("dateDebut"), f.date()));
                p.add(cb.greaterThanOrEqualTo(r.get("dateFin"), f.date()));
            }
            if (present(f.destination()) || present(f.sousCategorie()) || f.categorie() != null
                    || f.dureeMin() != null || f.dureeMax() != null || present(f.difficulte())
                    || present(f.langue()) || f.voyageurs() != null || !mots(f.mots()).isEmpty()) {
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
        if (present(f.difficulte())) p.add(cb.equal(cb.lower(r.get("niveauDifficulte")), f.difficulte().trim().toLowerCase(Locale.ROOT)));
        if (present(f.langue())) p.add(contient(cb, r.get("langues"), f.langue()));
        if (f.voyageurs() != null) p.add(cb.or(cb.isNull(r.get("capaciteMax")), cb.greaterThanOrEqualTo(r.<Integer>get("capaciteMax"), f.voyageurs())));
        var mots = mots(f.mots());
        if (!mots.isEmpty()) {
            p.add(cb.or(mots.stream().flatMap(m -> java.util.stream.Stream.of(
                    contient(cb, r.get("titre"), m), contient(cb, r.get("sousCategorie"), m))).toArray(Predicate[]::new)));
        }
    }
    /** « Tunis & Carthage » : l'un OU l'autre, dans l'un des champs donnes. */
    @SafeVarargs
    private static void termes(List<Predicate> p, CriteriaBuilder cb, String q, Expression<String>... champs) {
        if (!present(q)) return;
        var termes = Arrays.stream(q.split("&")).filter(CataloguePublicService::present).toList();
        if (termes.isEmpty()) return;
        p.add(cb.or(termes.stream().flatMap(t -> Arrays.stream(champs).map(c -> contient(cb, c, t))).toArray(Predicate[]::new)));
    }
    private static List<String> mots(String liste) {
        return !present(liste) ? List.of() : Arrays.stream(liste.split(",")).map(String::trim).filter(m -> !m.isEmpty()).toList();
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
