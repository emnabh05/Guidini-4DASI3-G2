package com.guidini.ms2.web.controller;

import com.guidini.ms2.client.*;
import com.guidini.ms2.config.KeycloakSecurity;
import com.guidini.ms2.domain.*;
import com.guidini.ms2.repository.*;
import feign.FeignException;
import feign.Request;
import feign.RequestTemplate;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import java.util.Map;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:controleurs;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "spring.jpa.open-in-view=false",
        "eureka.client.enabled=false",
        "ms2.kafka.publication.enabled=false",
        "guidini.security.statut-compte-ttl=PT0S"
})
class ControleursTest {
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
        when(ms1.utilisateur(anyLong())).thenReturn(new UtilisateurMs1(1L, "PRESTATAIRE", "ACTIF"));
        when(ms1.moi()).thenAnswer(i -> new UtilisateurMs1(KeycloakSecurity.idMetier(), "PRESTATAIRE", "ACTIF"));
        when(ms1.prestataire(anyLong())).thenReturn(new PrestataireMs1(1L, "Agence Test"));
    }

    private FeignException erreurMs1(int status) {
        Request requete = Request.create(Request.HttpMethod.GET, "/api/utilisateurs/1", Map.of(), null,
                new RequestTemplate());
        return FeignException.errorStatus("Ms1Client", feign.Response.builder()
                .status(status).request(requete).headers(Map.of()).build());
    }

    private void creationActivite(String role, int attendu) throws Exception {
        mvc.perform(post("/api/produits").with(acteur(1, role))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categorie\":\"ACTIVITE\",\"titre\":\"Plongee\"}"))
                .andExpect(status().is(attendu));
    }

    @Test
    void creationRefuseeSiAgenceAbsenteOuInactiveDansMs1() throws Exception {
        when(ms1.utilisateur(1L)).thenReturn(new UtilisateurMs1(1L, "PRESTATAIRE", "EN_ATTENTE_VALIDATION"));
        creationActivite("PRESTATAIRE", 403);
        when(ms1.utilisateur(1L)).thenReturn(new UtilisateurMs1(1L, "TOURISTE", "ACTIF"));
        creationActivite("PRESTATAIRE", 403);
        when(ms1.utilisateur(1L)).thenReturn(new UtilisateurMs1(1L, "PRESTATAIRE", "ACTIF"));
        doThrow(erreurMs1(404)).when(ms1).prestataire(1L);
        creationActivite("PRESTATAIRE", 403);
        Assertions.assertEquals(0, produits.count());
    }

    @Test
    void creationImpossibleSiMs1NeRepondPas() throws Exception {
        doThrow(erreurMs1(503)).when(ms1).utilisateur(1L);
        creationActivite("PRESTATAIRE", 503);
        Assertions.assertEquals(0, produits.count());
    }

    @Test
    void actuatorExposeLaSanteEtLeStockageDesImages() throws Exception {
        mvc.perform(get("/actuator/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"))
                .andExpect(jsonPath("$.components.db.status").value("UP"))
                .andExpect(jsonPath("$.components.stockageImages.status").value("UP"));
    }

    @Test
    void adminCreeSansVerificationAgence() throws Exception {
        creationActivite("ADMIN", 201);
        verify(ms1, never()).utilisateur(anyLong());
        verify(ms1, never()).prestataire(anyLong());
    }

    /** Toutes les ecritures d'un proprietaire sur son brouillon, avec un jeton encore valide. */
    private void ecrituresRefusees(int attendu) throws Exception {
        Produit p = produit(StatutPublication.BROUILLON);
        String url = "/api/produits/" + p.getIdProduit();
        String etape = "/api/etapes/" + p.getEtapes().get(0).getIdEtape();
        String json = "{\"categorie\":\"CIRCUIT\",\"titre\":\"Modifie\"}";
        for (var requete : java.util.List.of(
                put(url).contentType(MediaType.APPLICATION_JSON).content(json),
                post(url + "/soumettre"), patch(url + "/archiver"), delete(url), delete(etape))) {
            mvc.perform(requete.with(acteur(1, "PRESTATAIRE"))).andExpect(status().is(attendu));
        }
        Produit apres = produits.findById(p.getIdProduit()).orElseThrow();
        Assertions.assertEquals("Circuit Tunis", apres.getTitre());
        Assertions.assertEquals(StatutPublication.BROUILLON, apres.getStatut());
    }

    @Test
    void compteNonActifNePeutPlusEcrireMalgreUnJetonValide() throws Exception {
        doReturn(new UtilisateurMs1(1L, "PRESTATAIRE", "SUSPENDU")).when(ms1).moi();
        ecrituresRefusees(403);
        doThrow(erreurMs1(403)).when(ms1).moi(); // reponse reelle de MS1 pour un compte suspendu
        ecrituresRefusees(403);
        doReturn(new UtilisateurMs1(2L, "PRESTATAIRE", "ACTIF")).when(ms1).moi(); // compte d'un autre
        ecrituresRefusees(403);
    }

    @Test
    void ecritureRefuseeMaisCatalogueLisibleSiMs1NeRepondPas() throws Exception {
        doThrow(erreurMs1(503)).when(ms1).moi();
        ecrituresRefusees(503);
        Produit publie = produit(StatutPublication.PUBLIEE);
        mvc.perform(get("/api/produits/" + publie.getIdProduit())).andExpect(status().isOk());
    }

    @Test
    void compteActifPeutToujoursArchiver() throws Exception {
        Produit p = produit(StatutPublication.BROUILLON);
        mvc.perform(patch("/api/produits/" + p.getIdProduit() + "/archiver").with(acteur(1, "PRESTATAIRE")))
                .andExpect(status().isOk());
    }

    private RequestPostProcessor jwtDe(long id, String role) {
        return org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt().jwt(j -> j.subject("kc-"+id).claim("guidini_id", (long) id)).authorities(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_" + role));
    }

    private RequestPostProcessor acteur(long id, String role) {
        return jwtDe(id, role);
    }

    private Produit produit(StatutPublication statut) {
        Produit p = new Produit();
        p.setTitre("Circuit Tunis");
        p.setCategorie(CategorieProduit.CIRCUIT);
        p.setProprietaireId(1L);
        p.setStatut(statut);
        EtapeCircuit e = new EtapeCircuit();
        e.setNumeroJour(1);
        e.setOrdre(1);
        e.setLieu("Medina");
        p.ajouterEtape(e);
        return produits.save(p);
    }

    @Test
    void cataloguePublicSansBrouillonsEtSansBoucleJson() throws Exception {
        produit(StatutPublication.BROUILLON);
        Produit publie = produit(StatutPublication.PUBLIEE);
        mvc.perform(get("/api/produits"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].etapes[0].lieu").value("Medina"))
                .andExpect(jsonPath("$[0].etapes[0].produit").doesNotExist());
        mvc.perform(get("/api/produits/" + publie.getIdProduit()))
                .andExpect(status().isOk());
    }

    @Test
    void anonymeNePeutPasCreerEtBrouillonNonPublic() throws Exception {
        mvc.perform(post("/api/produits").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"categorie\":\"ACTIVITE\"}"))
                .andExpect(status().isUnauthorized());
        Produit p = produit(StatutPublication.BROUILLON);
        mvc.perform(get("/api/produits/" + p.getIdProduit())).andExpect(status().isNotFound());
    }

    @Test
    void creationCircuitAvecEtapesAvantCategorieEtLocationValide() throws Exception {
        String location = mvc.perform(post("/api/produits").with(acteur(1, "PRESTATAIRE"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                            {"etapes":[{"numeroJour":1,"ordre":1,"lieu":"Medina"}],
                             "categorie":"CIRCUIT","titre":"Circuit","statut":"PUBLIEE"}
                            """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.statut").value("BROUILLON"))
                .andExpect(jsonPath("$.etapes[0].idEtape").isNumber())
                .andReturn().getResponse().getHeader("Location");
        mvc.perform(get(location).with(acteur(1, "PRESTATAIRE"))).andExpect(status().isOk());
    }

    @Test
    void autreProprietaireEtPrestataireNePeuventPasValider() throws Exception {
        Produit p = produit(StatutPublication.BROUILLON);
        mvc.perform(patch("/api/produits/" + p.getIdProduit() + "/archiver")
                        .with(acteur(2, "PRESTATAIRE"))).andExpect(status().isForbidden());
        mvc.perform(post("/api/produits/" + p.getIdProduit() + "/accepter")
                        .with(acteur(1, "PRESTATAIRE"))).andExpect(status().isForbidden());
    }

    @Test
    void erreursMetierEtJsonOntLesCodesHttpAttendus() throws Exception {
        mvc.perform(post("/api/produits").with(acteur(1, "PRESTATAIRE"))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/produits").with(acteur(1, "PRESTATAIRE"))
                        .contentType(MediaType.APPLICATION_JSON).content("{"))
                .andExpect(status().isBadRequest());
        Produit p = produit(StatutPublication.PUBLIEE);
        mvc.perform(put("/api/produits/" + p.getIdProduit()).with(acteur(1, "PRESTATAIRE"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"categorie\":\"ACTIVITE\"}"))
                .andExpect(status().isConflict());
    }

    @Test
    void offreChargeProduitsEtEtapesSansSessionOuvertePendantJson() throws Exception {
        Produit p = produit(StatutPublication.PUBLIEE);
        mvc.perform(post("/api/offresTouristiques").with(acteur(1, "PRESTATAIRE"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"titre\":\"Pack\",\"produits\":[{\"idProduit\":" + p.getIdProduit() + "}]}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.produits[0].etapes[0].lieu").value("Medina"));
    }

    @Test
    void suppressionEtapePersisteEtRetourne204() throws Exception {
        Produit p = produit(StatutPublication.BROUILLON);
        Long idEtape = p.getEtapes().get(0).getIdEtape();
        mvc.perform(delete("/api/etapes/" + idEtape).with(acteur(1, "PRESTATAIRE")))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/etapes/" + idEtape)).andExpect(status().isNotFound());
    }
}
