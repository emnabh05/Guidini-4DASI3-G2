package com.guidini.ms2.web.controller;

import com.guidini.ms2.client.*;
import com.guidini.ms2.domain.*;
import com.guidini.ms2.repository.*;
import java.math.BigDecimal;
import java.time.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:catalogue;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop", "eureka.client.enabled=false",
        "ms2.kafka.publication.enabled=false", "guidini.meteo.active=false"})
class CataloguePublicTest {
    @Autowired WebApplicationContext context;
    @Autowired ProduitRepository produits;
    @Autowired OffreProduitRepository offres;
    @MockitoBean Ms1Client ms1;
    MockMvc mvc;
    @BeforeEach void preparer() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        offres.deleteAll(); produits.deleteAll();
        when(ms1.moi()).thenReturn(new UtilisateurMs1(12L, "PRESTATAIRE", "ACTIF"));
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
    @Autowired com.guidini.ms2.service.CataloguePublicService cataloguePublic;
    @Test void meteoPubliqueDesSeulsProduitsPublies() throws Exception {
        Produit p = produit("Musee", StatutPublication.PUBLIEE, 25);
        produit("Medina", StatutPublication.PUBLIEE, 30);
        Produit brouillon = produit("Secret", StatutPublication.BROUILLON, 10);
        brouillon.setDestination("Lieu secret"); produits.save(brouillon);
        // Meteo desactivee pendant les tests : reponse vide, jamais une erreur.
        mvc.perform(get("/api/produits/meteo")).andExpect(status().isOk()).andExpect(jsonPath("$.length()").value(0));
        mvc.perform(get("/api/produits/meteo-carte")).andExpect(status().isOk()).andExpect(jsonPath("$.heures.length()").value(0));
        mvc.perform(get("/api/produits/meteo?idProduit=" + p.getIdProduit())).andExpect(status().isOk());
        mvc.perform(get("/api/produits/meteo?idProduit=" + brouillon.getIdProduit())).andExpect(status().isNotFound());
        Assertions.assertEquals(java.util.List.of("Tunis"), cataloguePublic.destinationsMeteo().stream().map(l -> l.nom()).toList());
    }
    @Test void meteoDuGouvernoratSiLaDestinationEstMalEcrite() throws Exception {
        Produit p = produit("Quad", StatutPublication.PUBLIEE, 25);
        Assertions.assertTrue(cataloguePublic.gouvernoratMeteo(p.getIdProduit()).isEmpty());
        p.setAdresse("Désert de Kébili, gouvernorat de Kébili, Tunisie"); produits.save(p);
        Assertions.assertEquals("Kébili", cataloguePublic.gouvernoratMeteo(p.getIdProduit()).get(0).nom());
        p.setStatut(StatutPublication.BROUILLON); produits.save(p);
        Assertions.assertTrue(cataloguePublic.gouvernoratMeteo(p.getIdProduit()).isEmpty());
    }
    @Test void datePrevueVisibleParLesTouristes() throws Exception {
        Produit p = produit("Musee", StatutPublication.PUBLIEE, 25);
        p.setDatePrevue(LocalDate.of(2027, 1, 15)); produits.save(p);
        mvc.perform(get("/api/produits/" + p.getIdProduit())).andExpect(status().isOk())
                .andExpect(jsonPath("$.datePrevue").value("2027-01-15"));
    }
    static final String CIRCUIT = """
            {"categorie":"CIRCUIT","titre":"Sud","description":"Desert","destination":"Douz","prixAdulte":100,"capaciteMax":10,
             "dureeJours":2,"titresJours":["Tunis - Douz",""],"typeDepart":"PRISE_EN_CHARGE","modePriseEnCharge":"ARRETS",
             "confirmationDepart":"LA_VEILLE","minutesAvance":10,"arrets":%s,"zone":%s,
             "etapes":[{"numeroJour":1,"ordre":1,"lieu":"Zaafrane","titre":"Pique-nique","type":"REPAS","dureeMinutes":90,"tempsFort":true}]}""";
    static final String ARRETS = """
            [{"nom":"Tunis","heure":"06:00","latitude":36.8,"longitude":10.18},{"nom":"Sousse","heure":"08:15"}]""";

    @Test void programmeEtArretsEnregistresPublicsEtDupliques() throws Exception {
        String cree = mvc.perform(post("/api/produits").with(acteur("ADMIN")).contentType(MediaType.APPLICATION_JSON)
                .content(CIRCUIT.formatted(ARRETS, "[]"))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.arrets.length()").value(2)).andReturn().getResponse().getContentAsString();
        int id = com.jayway.jsonpath.JsonPath.read(cree, "$.idProduit");
        mvc.perform(post("/api/produits/" + id + "/publier").with(acteur("ADMIN"))).andExpect(status().isOk());
        mvc.perform(get("/api/produits/" + id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.titresJours[0]").value("Tunis - Douz")).andExpect(jsonPath("$.titresJours.length()").value(2))
                .andExpect(jsonPath("$.arrets[0].nom").value("Tunis")).andExpect(jsonPath("$.arrets[1].heure").value("08:15:00"))
                .andExpect(jsonPath("$.etapes[0].type").value("REPAS")).andExpect(jsonPath("$.etapes[0].dureeMinutes").value(90))
                .andExpect(jsonPath("$.etapes[0].tempsFort").value(true));
        mvc.perform(post("/api/produits/" + id + "/dupliquer").with(acteur("ADMIN"))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.arrets[1].nom").value("Sousse")).andExpect(jsonPath("$.etapes[0].titre").value("Pique-nique"));
        // La modification remplace les listes, sans laisser d'ancien arret.
        String copie = CIRCUIT.formatted("[{\"nom\":\"Hammamet\",\"heure\":\"07:00\"}]", "[]");
        mvc.perform(put("/api/produits/" + id + "/complet").with(acteur("ADMIN")).contentType(MediaType.APPLICATION_JSON).content(copie))
                .andExpect(status().isOk()).andExpect(jsonPath("$.arrets.length()").value(1)).andExpect(jsonPath("$.arrets[0].nom").value("Hammamet"));
        // Programme cache : absent de la fiche publique, conserve pour la gestion.
        String cache = copie.replaceFirst("\\{", "{\"afficherItineraire\":false,");
        mvc.perform(put("/api/produits/" + id + "/complet").with(acteur("ADMIN")).contentType(MediaType.APPLICATION_JSON).content(cache)).andExpect(status().isOk());
        mvc.perform(get("/api/produits/" + id)).andExpect(jsonPath("$.etapes.length()").value(0)).andExpect(jsonPath("$.titresJours.length()").value(0));
        mvc.perform(get("/api/produits/" + id + "/gestion").with(acteur("ADMIN"))).andExpect(jsonPath("$.etapes.length()").value(1));
    }

    @Test void plusieursZonesDontUneExclue() throws Exception {
        String z = "{\"latitude\":%s,\"longitude\":%s,\"numero\":%s,\"exclusion\":%s}";
        String zones = "[" + String.join(",", z.formatted(36, 10, 0, false), z.formatted(35, 10, 0, false), z.formatted(35, 11, 0, false),
                z.formatted(35.6, 10.1, 1, true), z.formatted(35.4, 10.1, 1, true), z.formatted(35.4, 10.3, 1, true)) + "]";
        String cree = mvc.perform(post("/api/produits").with(acteur("ADMIN")).contentType(MediaType.APPLICATION_JSON)
                .content(CIRCUIT.formatted(ARRETS, zones))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        int id = com.jayway.jsonpath.JsonPath.read(cree, "$.idProduit");
        mvc.perform(get("/api/produits/" + id + "/gestion").with(acteur("ADMIN"))).andExpect(jsonPath("$.zone.length()").value(6))
                .andExpect(jsonPath("$.zone[5].numero").value(1)).andExpect(jsonPath("$.zone[5].exclusion").value(true));
        // Deux coins seulement dans la seconde zone.
        mvc.perform(post("/api/produits").with(acteur("ADMIN")).contentType(MediaType.APPLICATION_JSON)
                .content(CIRCUIT.formatted(ARRETS, zones.replaceFirst("\"numero\":1", "\"numero\":0")))).andExpect(status().isBadRequest());
    }

    @Test void departIncoherentRefuse() throws Exception {
        for (String corps : new String[]{
                CIRCUIT.formatted("[{\"nom\":\" \"}]", "[]"),
                CIRCUIT.formatted("[{\"nom\":\"A\",\"heure\":\"08:00\"},{\"nom\":\"B\",\"heure\":\"07:00\"}]", "[]"),
                CIRCUIT.formatted("[{\"nom\":\"A\",\"latitude\":36.8}]", "[]"),
                CIRCUIT.formatted("[]", "[{\"latitude\":36,\"longitude\":10},{\"latitude\":35,\"longitude\":10}]")})
            mvc.perform(post("/api/produits").with(acteur("ADMIN")).contentType(MediaType.APPLICATION_JSON).content(corps))
                    .andExpect(status().isBadRequest());
        // Brouillon sans arret : accepte, mais pas publiable.
        String cree = mvc.perform(post("/api/produits").with(acteur("ADMIN")).contentType(MediaType.APPLICATION_JSON)
                .content(CIRCUIT.formatted("[]", "[]"))).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        int id = com.jayway.jsonpath.JsonPath.read(cree, "$.idProduit");
        mvc.perform(post("/api/produits/" + id + "/publier").with(acteur("ADMIN"))).andExpect(status().isBadRequest());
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
