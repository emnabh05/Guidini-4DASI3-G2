package com.guidini.ms2.web.controller;

import com.guidini.ms2.client.*;
import com.guidini.ms2.config.KeycloakSecurity;
import com.guidini.ms2.repository.*;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.*;
import org.springframework.test.web.servlet.request.*;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Cycle de vie complet (creer, lire, modifier, supprimer) par les vraies routes HTTP, sur une base H2 en memoire. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:crud;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop", "spring.jpa.open-in-view=false", "eureka.client.enabled=false",
        "ms2.kafka.publication.enabled=false", "guidini.meteo.active=false", "guidini.security.statut-compte-ttl=PT0S"})
class CrudCompletTest {
    private static final long ADMIN = 1, PRESTATAIRE = 12, AUTRE = 13;

    @Autowired WebApplicationContext context;
    @Autowired ProduitRepository produits;
    @Autowired OffreProduitRepository offres;
    @MockitoBean Ms1Client ms1;
    private MockMvc mvc;

    @BeforeEach
    void preparer() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        offres.deleteAll();
        produits.deleteAll();
        when(ms1.moi()).thenAnswer(i -> new UtilisateurMs1(KeycloakSecurity.idMetier(), "PRESTATAIRE", "ACTIF"));
        when(ms1.utilisateur(anyLong())).thenAnswer(i -> new UtilisateurMs1(i.getArgument(0), "PRESTATAIRE", "ACTIF"));
        when(ms1.prestataire(anyLong())).thenReturn(new PrestataireMs1(1L, "Agence Test"));
    }

    private ResultActions appeler(long id, MockHttpServletRequestBuilder requete, String corps) throws Exception {
        requete.with(jwt().jwt(j -> j.subject("kc-" + id).claim("guidini_id", id))
                .authorities(new SimpleGrantedAuthority(id == ADMIN ? "ROLE_ADMIN" : "ROLE_PRESTATAIRE")));
        return mvc.perform(corps == null ? requete : requete.contentType(MediaType.APPLICATION_JSON).content(corps));
    }

    private int lire(ResultActions r, String champ) throws Exception {
        return JsonPath.read(r.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8), champ);
    }

    private static String activite(String titre) {
        return """
                {"titre":"%s","description":"Avec un guide","categorie":"ACTIVITE","destination":"Tunis",
                 "dureeMinutes":180,"prixAdulte":45.5,"capaciteMin":2,"capaciteMax":15}""".formatted(titre);
    }

    private static String circuit(String titre, String etapes) {
        return """
                {"titre":"%s","description":"Deux jours","categorie":"CIRCUIT","destination":"Kairouan",
                 "dureeJours":2,"prixAdulte":320,"capaciteMax":12,"etapes":[%s]}""".formatted(titre, etapes);
    }

    private static String offre(String titre, int... ids) {
        String liste = java.util.Arrays.stream(ids).mapToObj(i -> "{\"idProduit\":" + i + "}")
                .collect(java.util.stream.Collectors.joining(","));
        return """
                {"titre":"%s","description":"Pack","prixGlobal":300,"dateDebut":"%s","dateFin":"%s","produits":[%s]}"""
                .formatted(titre, LocalDate.now().minusDays(1), LocalDate.now().plusMonths(2), liste);
    }

    private int creer(long id, String url, String corps, String cle) throws Exception {
        return lire(appeler(id, post(url), corps).andExpect(status().isCreated())
                .andExpect(jsonPath("$.statut").value("BROUILLON")), cle);
    }

    private int produitPublie(String corps) throws Exception {
        int id = creer(ADMIN, "/api/produits", corps, "$.idProduit");
        appeler(ADMIN, post("/api/produits/" + id + "/publier"), null).andExpect(status().isOk());
        return id;
    }

    @Test
    void activite() throws Exception {
        int id = creer(PRESTATAIRE, "/api/produits", activite("Médina de Tunis"), "$.idProduit");
        String url = "/api/produits/" + id;
        appeler(PRESTATAIRE, get(url + "/gestion"), null).andExpect(status().isOk())
                .andExpect(jsonPath("$.titre").value("Médina de Tunis")).andExpect(jsonPath("$.prixAdulte").value(45.5));
        appeler(PRESTATAIRE, get("/api/produits/mes-publications"), null).andExpect(jsonPath("$.length()").value(1));
        appeler(PRESTATAIRE, put(url), activite("Médina et souks")).andExpect(status().isOk());
        appeler(PRESTATAIRE, get(url + "/gestion"), null).andExpect(jsonPath("$.titre").value("Médina et souks"));
        // Un autre prestataire ne peut ni lire, ni modifier, ni supprimer.
        appeler(AUTRE, get(url + "/gestion"), null).andExpect(status().isForbidden());
        appeler(AUTRE, put(url), activite("Pirate")).andExpect(status().isForbidden());
        appeler(AUTRE, delete(url), null).andExpect(status().isForbidden());
        // Validation : en attente puis publiee, donc plus modifiable ni supprimable par le prestataire.
        appeler(PRESTATAIRE, post(url + "/soumettre"), null).andExpect(jsonPath("$.statut").value("EN_ATTENTE"));
        appeler(PRESTATAIRE, delete(url), null).andExpect(status().isConflict());
        appeler(ADMIN, post(url + "/accepter"), null).andExpect(jsonPath("$.statut").value("PUBLIEE"));
        mvc.perform(get(url)).andExpect(status().isOk());
        appeler(PRESTATAIRE, put(url), activite("Trop tard")).andExpect(status().isConflict());
        appeler(ADMIN, put(url), activite("Corrigé par admin")).andExpect(jsonPath("$.statut").value("PUBLIEE"));
        int copie = lire(appeler(PRESTATAIRE, post(url + "/dupliquer"), null).andExpect(status().isCreated()), "$.idProduit");
        Assertions.assertNotEquals(id, copie);
        appeler(PRESTATAIRE, patch(url + "/archiver"), null).andExpect(jsonPath("$.statut").value("ARCHIVEE"));
        mvc.perform(get(url)).andExpect(status().isNotFound());
        appeler(PRESTATAIRE, delete(url), null).andExpect(status().isNoContent());
        appeler(PRESTATAIRE, get(url + "/gestion"), null).andExpect(status().isNotFound());
    }

    @Test
    void circuitEtEtapes() throws Exception {
        int id = creer(PRESTATAIRE, "/api/produits",
                circuit("Kairouan", "{\"numeroJour\":1,\"ordre\":1,\"lieu\":\"Kairouan\"}"), "$.idProduit");
        String url = "/api/produits/" + id;
        int etape = lire(appeler(PRESTATAIRE, post(url + "/etapes"),
                "{\"numeroJour\":2,\"ordre\":1,\"lieu\":\"El Jem\"}").andExpect(status().isCreated()), "$.idEtape");
        appeler(PRESTATAIRE, get(url + "/gestion"), null).andExpect(jsonPath("$.etapes.length()").value(2));
        appeler(PRESTATAIRE, put("/api/etapes/" + etape), "{\"numeroJour\":2,\"ordre\":1,\"lieu\":\"Sousse\"}")
                .andExpect(status().isOk());
        appeler(PRESTATAIRE, get("/api/etapes/" + etape), null).andExpect(jsonPath("$.lieu").value("Sousse"));
        appeler(PRESTATAIRE, patch("/api/etapes/" + etape + "/ordre?numeroJour=1&ordre=2"), null).andExpect(status().isOk());
        appeler(PRESTATAIRE, get("/api/etapes/" + etape), null).andExpect(jsonPath("$.numeroJour").value(1));
        appeler(PRESTATAIRE, delete("/api/etapes/" + etape), null).andExpect(status().isNoContent());
        // Modification du formulaire : le circuit et ses etapes ensemble.
        appeler(PRESTATAIRE, put(url + "/complet"), circuit("Kairouan et El Jem",
                "{\"numeroJour\":1,\"ordre\":1,\"lieu\":\"Kairouan\"},{\"numeroJour\":2,\"ordre\":1,\"lieu\":\"El Jem\"}"))
                .andExpect(status().isOk());
        appeler(PRESTATAIRE, get(url + "/gestion"), null).andExpect(jsonPath("$.titre").value("Kairouan et El Jem"))
                .andExpect(jsonPath("$.etapes.length()").value(2));
        // Refus motive, correction, puis suppression.
        appeler(PRESTATAIRE, post(url + "/soumettre"), null).andExpect(status().isOk());
        appeler(ADMIN, post(url + "/refuser?motif=Preciser"), null).andExpect(jsonPath("$.statut").value("REFUSEE"));
        appeler(PRESTATAIRE, put(url + "/complet"), circuit("Sans etape", "")).andExpect(status().isOk());
        appeler(PRESTATAIRE, post(url + "/soumettre"), null).andExpect(status().isBadRequest());
        appeler(PRESTATAIRE, delete(url), null).andExpect(status().isNoContent());
        Assertions.assertEquals(0, produits.count());
    }

    @Test
    void offreTouristique() throws Exception {
        int a = produitPublie(activite("Médina")), b = produitPublie(circuit("Kairouan", "{\"numeroJour\":1,\"ordre\":1,\"lieu\":\"Kairouan\"}"));
        int id = creer(ADMIN, "/api/offresTouristiques", offre("Pack", a), "$.idOffre");
        String url = "/api/offresTouristiques/" + id;
        appeler(ADMIN, post(url + "/produits/" + b), null).andExpect(jsonPath("$.produits.length()").value(2));
        appeler(ADMIN, delete(url + "/produits/" + b), null).andExpect(jsonPath("$.produits.length()").value(1));
        appeler(ADMIN, put(url), offre("Pack Découverte", a)).andExpect(status().isOk());
        appeler(ADMIN, get(url + "/gestion"), null).andExpect(jsonPath("$.titre").value("Pack Découverte"));
        appeler(PRESTATAIRE, delete(url), null).andExpect(status().isForbidden());
        appeler(ADMIN, post(url + "/publier"), null).andExpect(jsonPath("$.statut").value("PUBLIEE"));
        mvc.perform(get(url)).andExpect(status().isOk());
        appeler(ADMIN, delete(url), null).andExpect(status().isConflict());
        appeler(ADMIN, put(url), offre("Pack en ligne", a, b)).andExpect(jsonPath("$.statut").value("PUBLIEE"))
                .andExpect(jsonPath("$.produits.length()").value(2));
        // Archivee : republication refusee tant qu'un produit inclus est archive.
        appeler(ADMIN, patch(url + "/archiver"), null).andExpect(jsonPath("$.statut").value("ARCHIVEE"));
        appeler(ADMIN, patch("/api/produits/" + a + "/archiver"), null).andExpect(status().isOk());
        appeler(ADMIN, delete("/api/produits/" + a), null).andExpect(status().isConflict());
        appeler(ADMIN, post(url + "/publier"), null).andExpect(status().isBadRequest());
        appeler(ADMIN, post("/api/produits/" + a + "/publier"), null).andExpect(status().isOk());
        appeler(ADMIN, post(url + "/publier"), null).andExpect(jsonPath("$.statut").value("PUBLIEE"));
        int copie = lire(appeler(ADMIN, post(url + "/dupliquer"), null).andExpect(status().isCreated()), "$.idOffre");
        appeler(ADMIN, delete("/api/offresTouristiques/" + copie), null).andExpect(status().isNoContent());
        appeler(ADMIN, patch(url + "/archiver"), null).andExpect(status().isOk());
        appeler(ADMIN, delete(url), null).andExpect(status().isNoContent());
        Assertions.assertEquals(0, offres.count());
        Assertions.assertEquals(2, produits.count(), "Les produits inclus sont conserves.");
    }
}
