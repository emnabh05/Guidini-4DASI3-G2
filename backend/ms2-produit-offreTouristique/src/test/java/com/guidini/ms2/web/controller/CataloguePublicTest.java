package com.guidini.ms2.web.controller;

import com.guidini.ms2.domain.*;
import com.guidini.ms2.repository.*;
import java.math.BigDecimal;
import java.time.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:catalogue;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop", "eureka.client.enabled=false",
        "ms2.kafka.publication.enabled=false"})
class CataloguePublicTest {
    @Autowired WebApplicationContext context;
    @Autowired ProduitRepository produits;
    @Autowired OffreProduitRepository offres;
    MockMvc mvc;
    @BeforeEach void preparer() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        offres.deleteAll(); produits.deleteAll();
    }
    /** Identite portee par le jeton Keycloak (claim guidini_id + realm role). */
    org.springframework.test.web.servlet.request.RequestPostProcessor acteur(String role) {
        return org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt().jwt(j -> j.subject("kc-"+12L).claim("guidini_id", (long) 12L)).authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_" + role));
    }
    @Test void sansJetonOuAvecEnTetesForgesRefuse() throws Exception {
        mvc.perform(get("/api/produits/mes-publications")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/produits/mes-publications").header("X-User-Id", "12").header("X-User-Role", "ADMIN"))
                .andExpect(status().isUnauthorized());
        // jeton valide mais sans guidini_id exploitable
        mvc.perform(get("/api/produits/mes-publications").with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt()
                .authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_PRESTATAIRE"))))
                .andExpect(status().isUnauthorized());
    }
    Produit produit(String titre, StatutPublication statut, int prix) {
        Produit p = new Produit(); p.setTitre(titre); p.setStatut(statut);
        p.setCategorie(CategorieProduit.ACTIVITE); p.setDestination("Tunis");
        p.setSousCategorie("Culture"); p.setDureeMinutes(90); p.setPrixAdulte(BigDecimal.valueOf(prix));
        p.setCreatedBy(1L); p.setValidatedBy(2L); p.setMotifRefus("Interne"); p.setProprietaireId(12L);
        return produits.save(p);
    }
    OffreProduit offre(Produit p, LocalDate debut, LocalDate fin) {
        OffreProduit o = new OffreProduit(); o.setTitre("Pack Tunis"); o.setStatut(StatutPublication.PUBLIEE);
        o.setDateDebut(debut); o.setDateFin(fin); o.setPrixGlobal(BigDecimal.TEN); o.ajouterProduit(p);
        return offres.save(o);
    }
    @Test void consultationAvecEtSansIdentiteEtChampsPublics() throws Exception {
        Produit p = produit("Musee", StatutPublication.PUBLIEE, 25);
        Produit brouillon = produit("Secret", StatutPublication.BROUILLON, 10);
        for (boolean connecte : new boolean[]{false, true}) {
            var req = get("/api/produits"); if (connecte) req.with(acteur("TOURISTE"));
            mvc.perform(req).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                    .andExpect(jsonPath("$[0].validatedBy").doesNotExist())
                    .andExpect(jsonPath("$[0].motifRefus").doesNotExist())
                    .andExpect(jsonPath("$[0].createdBy").doesNotExist());
        }
        mvc.perform(get("/api/produits/" + brouillon.getIdProduit())).andExpect(status().isNotFound());
        mvc.perform(get("/api/produits/" + p.getIdProduit() + "/etapes")).andExpect(status().isBadRequest());
    }
    @Test void touristeInterditDeGestionEtIdentiteIssueDesEntetes() throws Exception {
        Produit p = produit("Musee", StatutPublication.BROUILLON, 25);
        mvc.perform(get("/api/produits/mes-publications")).andExpect(status().isUnauthorized());
        for (String route : new String[]{"/api/produits/mes-publications", "/api/produits/gestion", "/api/offresTouristiques/demandes-publication", "/api/produits/" + p.getIdProduit() + "/gestion"})
            mvc.perform(get(route).with(acteur("TOURISTE"))).andExpect(status().isForbidden());
        mvc.perform(post("/api/produits").with(acteur("TOURISTE"))
                .contentType(MediaType.APPLICATION_JSON).content("{}")) .andExpect(status().isForbidden());
        mvc.perform(patch("/api/produits/" + p.getIdProduit() + "/archiver")
                .with(acteur("TOURISTE"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/produits/mes-publications").with(acteur("PRESTATAIRE")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1));
    }
    @Test void filtresCombinesPaginationTriEtValidation() throws Exception {
        produit("Musee cher", StatutPublication.PUBLIEE, 80);
        produit("Musee abordable", StatutPublication.PUBLIEE, 20);
        produit("Musee cache", StatutPublication.BROUILLON, 15);
        mvc.perform(get("/api/produits/recherche?q=musee&destination=Tunis&categorie=ACTIVITE&sousCategorie=Culture&prixMin=10&prixMax=100&dureeMin=60&dureeMax=120&size=1&sort=prix,asc"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.totalPages").value(2)).andExpect(jsonPath("$.content[0].titre").value("Musee abordable"));
        for (String param : new String[]{"prixMin=100&prixMax=10", "dureeMin=90&dureeMax=30", "page=-1", "size=101", "sort=validatedBy,asc", "categorie=INCONNUE"})
            mvc.perform(get("/api/produits/recherche?" + param)).andExpect(status().isBadRequest());
    }
    @Test void offresValidesEtProduitsToujoursPublies() throws Exception {
        Produit p = produit("Musee", StatutPublication.PUBLIEE, 25);
        LocalDate jour = LocalDate.now();
        OffreProduit valide = offre(p, jour, jour);
        OffreProduit expiree = offre(p, jour.minusDays(3), jour.minusDays(1));
        OffreProduit future = offre(p, jour.plusDays(1), jour.plusDays(3));
        mvc.perform(get("/api/offresTouristiques")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].produits[0].motifRefus").doesNotExist());
        mvc.perform(get("/api/offresTouristiques/recherche?destination=Tunis&prixMax=20"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/offresTouristiques/" + valide.getIdOffre()).with(acteur("TOURISTE")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.produits[0].idProduit").value(p.getIdProduit()));
        for (OffreProduit o : new OffreProduit[]{expiree, future})
            mvc.perform(get("/api/offresTouristiques/" + o.getIdOffre())).andExpect(status().isNotFound());
        p.setStatut(StatutPublication.ARCHIVEE); produits.save(p);
        mvc.perform(get("/api/offresTouristiques/" + valide.getIdOffre())).andExpect(status().isNotFound());
        mvc.perform(get("/api/offresTouristiques/recherche")).andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test void nouveauxFiltresDifficulteLangueVoyageursMotsEtTermesMultiples() throws Exception {
        Produit quad = produit("Quad dans les dunes", StatutPublication.PUBLIEE, 60);
        quad.setNiveauDifficulte("Moyen"); quad.setLangues("Fran\u00e7ais, Anglais"); quad.setCapaciteMax(8);
        quad.setSousCategorie("Aventure"); produits.save(quad);
        Produit musee = produit("Visite du mus\u00e9e", StatutPublication.PUBLIEE, 15);
        musee.setNiveauDifficulte("Facile"); musee.setLangues("Fran\u00e7ais"); musee.setCapaciteMax(30);
        produits.save(musee);
        String base = "/api/produits/recherche?";
        mvc.perform(get(base + "difficulte=moyen")).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].titre").value("Quad dans les dunes"));
        mvc.perform(get(base + "langue=anglais")).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(base + "voyageurs=10")).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].titre").value("Visite du mus\u00e9e"));
        mvc.perform(get(base + "mots=quad,plage")).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(base + "mots=aventure")).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(base + "q={q}", "quad & mus\u00e9e")).andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(get(base + "q={q}", "inconnu & absent")).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get(base + "voyageurs=0")).andExpect(status().isBadRequest());
        LocalDate jour = LocalDate.now();
        offre(quad, jour, jour.plusDays(2));
        String offres = "/api/offresTouristiques/recherche?";
        mvc.perform(get(offres + "date=" + jour.plusDays(1))).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(offres + "date=" + jour.plusDays(5))).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get(offres + "difficulte=moyen")).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(offres + "difficulte=facile")).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test void dureesNormaliseesEtEtapesOrdonneesPourTouriste() throws Exception {
        produit("Activite courte", StatutPublication.PUBLIEE, 10);
        Produit circuit = new Produit(); circuit.setTitre("Circuit deux jours");
        circuit.setCategorie(CategorieProduit.CIRCUIT); circuit.setDureeJours(2);
        circuit.setStatut(StatutPublication.PUBLIEE);
        for (int jour : new int[]{2, 1}) {
            EtapeCircuit etape = new EtapeCircuit(); etape.setNumeroJour(jour);
            etape.setOrdre(1); etape.setLieu("Lieu " + jour); circuit.ajouterEtape(etape);
        }
        circuit = produits.save(circuit);
        mvc.perform(get("/api/produits/recherche?sort=duree,desc&size=1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].titre").value("Circuit deux jours"));
        mvc.perform(get("/api/produits/recherche?dureeMin=1440&dureeMax=2880"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/produits/" + circuit.getIdProduit() + "/etapes")
                .with(acteur("TOURISTE")))
                .andExpect(status().isOk()).andExpect(jsonPath("$[0].numeroJour").value(1))
                .andExpect(jsonPath("$[1].numeroJour").value(2));
    }
}
