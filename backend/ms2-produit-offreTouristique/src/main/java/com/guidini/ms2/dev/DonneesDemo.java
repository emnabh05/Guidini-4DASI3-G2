package com.guidini.ms2.dev;

import com.guidini.ms2.domain.OffreProduit;
import com.guidini.ms2.domain.Produit;
import com.guidini.ms2.repository.OffreProduitRepository;
import com.guidini.ms2.repository.ProduitRepository;
import java.io.InputStream;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Profil "dev" : remplit une base vide avec le catalogue de demonstration. */
@Component
@Profile("dev")
public class DonneesDemo implements CommandLineRunner {
    record ProduitDemo(Long ref, Produit produit) {}
    record OffreDemo(List<Long> refs, OffreProduit offre) {}
    record Catalogue(List<ProduitDemo> produits, List<OffreDemo> offres) {}

    private final ProduitRepository produits;
    private final OffreProduitRepository offres;
    private final JsonMapper json;

    public DonneesDemo(ProduitRepository produits, OffreProduitRepository offres, JsonMapper json) {
        this.produits = produits;
        this.offres = offres;
        this.json = json;
    }

    @Override
    @Transactional
    public void run(String... args) throws Exception {
        if (produits.count() > 0 || offres.count() > 0) return;
        try (InputStream flux = new ClassPathResource("demo-catalogue.json").getInputStream()) {
            Catalogue catalogue = json.readValue(flux, Catalogue.class);
            Map<Long, Produit> parRef = new HashMap<>();
            for (ProduitDemo d : catalogue.produits()) parRef.put(d.ref(), produits.save(d.produit()));
            for (OffreDemo d : catalogue.offres()) {
                d.refs().forEach(ref -> d.offre().ajouterProduit(parRef.get(ref)));
                offres.save(d.offre());
            }
        }
    }
}
