package com.guidini.ms2.messaging;

import com.guidini.ms2.domain.CategorieProduit;
import com.guidini.ms2.domain.Produit;
import com.guidini.ms2.domain.StatutPublication;
import com.guidini.ms2.repository.ProduitRepository;
import com.guidini.ms2.service.ProduitService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;
import java.math.BigDecimal;
import java.util.List;
import static org.junit.jupiter.api.Assertions.*;

/** Avec la vraie base H2 : l'evenement est ecrit dans l'outbox avec le changement de statut, ou pas du tout. */
@SpringBootTest(properties = {"spring.datasource.url=jdbc:h2:mem:outbox;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop", "eureka.client.enabled=false",
        "ms2.kafka.publication.enabled=false"})
class OutboxIntegrationTest {
    @Autowired ProduitService service;
    @Autowired ProduitRepository produits;
    @Autowired EvenementOutboxRepository outbox;
    @Autowired TransactionTemplate tx;
    @Autowired JsonMapper mapper;

    private Produit brouillon() {
        Produit p = new Produit();
        p.setCategorie(CategorieProduit.ACTIVITE);
        p.setTitre("Outbox test");
        p.setDescription("d");
        p.setDestination("Tunis");
        p.setPrixAdulte(new BigDecimal("10.00"));
        p.setCapaciteMax(5);
        p.setDureeMinutes(60);
        return produits.save(service.creerProduit(p, 5L));
    }

    @Test
    void soumissionEcritLEvenementDansLOutboxAvecLeStatut() {
        outbox.deleteAll();
        Long id = brouillon().getIdProduit();
        assertEquals(0, outbox.count());          // un brouillon n'ecrit rien
        service.soumettreValidation(id);
        List<EvenementOutbox> lignes = outbox.findTop20ByOrderByIdAsc();
        assertEquals(1, lignes.size());
        ProductEvent e = mapper.readValue(lignes.get(0).getPayload(), ProductEvent.class);
        assertEquals(ProductEventType.PRODUCT_SUBMITTED, e.eventType());
        assertEquals(id, e.resourceId());
        assertEquals("PRODUCT:" + id, lignes.get(0).getCle());
        assertEquals(StatutPublication.EN_ATTENTE, produits.findById(id).orElseThrow().getStatut());
    }

    @Test
    void uneTransactionAnnuleeNEcritRienDansLOutbox() {
        Long id = brouillon().getIdProduit();
        outbox.deleteAll();
        assertThrows(IllegalStateException.class, () -> tx.executeWithoutResult(s -> {
            service.soumettreValidation(id);      // ecrit l'evenement dans la transaction...
            throw new IllegalStateException("echec apres l'operation");   // ...puis la transaction est annulee
        }));
        assertEquals(0, outbox.count());
        assertEquals(StatutPublication.BROUILLON, produits.findById(id).orElseThrow().getStatut());
    }
}
