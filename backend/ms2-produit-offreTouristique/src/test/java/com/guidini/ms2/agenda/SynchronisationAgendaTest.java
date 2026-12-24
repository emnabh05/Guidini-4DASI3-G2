package com.guidini.ms2.agenda;

import com.guidini.ms2.domain.*;
import com.guidini.ms2.repository.ProduitRepository;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;

import java.io.IOException;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPairGenerator;
import java.time.LocalDate;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Synchronisation vérifiée contre un faux Google local : aucun appel réel, clé RSA générée pour le test. */
class SynchronisationAgendaTest {

    private HttpServer google;
    private final List<String> appels = new ArrayList<>();
    private final List<String> corps = new ArrayList<>();
    private String presents = "{\"items\":[]}";
    private final ProduitRepository produits = mock(ProduitRepository.class);
    private SynchronisationAgenda synchro;

    @BeforeEach
    void preparer(@TempDir Path dossier) throws Exception {
        google = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        google.createContext("/", echange -> {
            String chemin = echange.getRequestURI().getPath();
            String recu = new String(echange.getRequestBody().readAllBytes(), StandardCharsets.UTF_8);
            String reponse = "{}";
            if (chemin.equals("/token")) {
                reponse = "{\"access_token\":\"jeton\",\"expires_in\":3600}";
            } else {
                appels.add(echange.getRequestMethod() + " " + chemin);
                corps.add(recu);
                if (echange.getRequestMethod().equals("GET")) reponse = presents;
            }
            byte[] octets = reponse.getBytes(StandardCharsets.UTF_8);
            echange.getResponseHeaders().add("Content-Type", "application/json");
            echange.sendResponseHeaders(200, octets.length);
            echange.getResponseBody().write(octets);
            echange.close();
        });
        google.start();
        String url = "http://127.0.0.1:" + google.getAddress().getPort();

        var generateur = KeyPairGenerator.getInstance("RSA");
        generateur.initialize(2048);
        String cle = Base64.getEncoder().encodeToString(generateur.generateKeyPair().getPrivate().getEncoded());
        Path fichier = Files.writeString(dossier.resolve("cle.json"), "{\"client_email\":\"test@exemple.test\",\"token_uri\":\""
                + url + "/token\",\"private_key\":\"-----BEGIN PRIVATE KEY-----\\n" + cle + "\\n-----END PRIVATE KEY-----\\n\"}");
        synchro = new SynchronisationAgenda(produits, mock(PlatformTransactionManager.class), "planning@group.calendar.google.com", fichier.toString(), url);
    }

    @AfterEach
    void arreter() {
        google.stop(0);
    }

    private Produit produit() {
        Produit produit = new Produit();
        produit.setIdProduit(7L);
        produit.setTitre("Plongee a Tabarka");
        produit.setCategorie(CategorieProduit.ACTIVITE);
        produit.setDestination("Tabarka");
        produit.setDatePrevue(LocalDate.now().plusDays(3));
        return produit;
    }

    private void publies(Produit... liste) {
        when(produits.findByStatut(StatutPublication.PUBLIEE)).thenReturn(List.of(liste));
    }

    @Test
    void unProduitDateCreeUnEvenementSurLaJourneeEntiere() {
        publies(produit());
        synchro.synchroniser();
        assertEquals(List.of("GET /calendars/planning@group.calendar.google.com/events", "POST /calendars/planning@group.calendar.google.com/events"), appels);
        assertTrue(corps.get(1).contains("Plongee a Tabarka"));
        assertTrue(corps.get(1).contains(LocalDate.now().plusDays(3).toString()));
    }

    @Test
    void unProduitRetireDisparaitDeLAgenda() {
        presents = "{\"items\":[{\"id\":\"guidiniproduit99\"}]}";
        publies();
        synchro.synchroniser();
        assertEquals("DELETE /calendars/planning@group.calendar.google.com/events/guidiniproduit99", appels.get(1));
    }

    @Test
    void rienNEstReenvoyeSiLEvenementEstAJourEtUnChangementDeDateLeRemplace() {
        Produit produit = produit();
        @SuppressWarnings("unchecked")
        var proprietes = (Map<String, Map<String, String>>) SynchronisationAgenda.evenement(produit).get("extendedProperties");
        presents = "{\"items\":[{\"id\":\"guidiniproduit7\",\"extendedProperties\":{\"private\":{\"empreinte\":\""
                + proprietes.get("private").get("empreinte") + "\"}}}]}";
        publies(produit);
        synchro.synchroniser();
        assertEquals(1, appels.size());

        produit.setDatePrevue(LocalDate.now().plusDays(5));
        synchro.synchroniser();
        assertEquals("PUT /calendars/planning@group.calendar.google.com/events/guidiniproduit7", appels.get(2));
    }
}
