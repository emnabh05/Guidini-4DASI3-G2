package com.guidini.ms2.service;

import com.guidini.ms2.domain.*;
import com.guidini.ms2.messaging.ProductEvent;
import com.guidini.ms2.messaging.ProductEventType;
import com.guidini.ms2.repository.*;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

/** Verifie quels evenements metier sont emis (ou non) par les services. */
class EvenementsMetierTest {
    private final ProduitRepository produits = mock(ProduitRepository.class);
    private final OffreProduitRepository offres = mock(OffreProduitRepository.class);
    private final ApplicationEventPublisher bus = mock(ApplicationEventPublisher.class);
    private final ProduitService produitService = new ProduitService(produits, bus);
    private final OffreProduitService offreService = new OffreProduitService(offres, produits, bus);

    private Produit activite() {
        Produit p = new Produit();
        p.setCategorie(CategorieProduit.ACTIVITE);
        p.setTitre("Visite");
        p.setDescription("Visite guidee");
        p.setDestination("Tunis");
        p.setPrixAdulte(new BigDecimal("30.00"));
        p.setCapaciteMax(10);
        p.setDureeMinutes(60);
        p.setProprietaireId(5L);
        ReflectionTestUtils.setField(p, "idProduit", 12L);
        when(produits.findById(12L)).thenReturn(Optional.of(p));
        when(produits.save(any(Produit.class))).thenAnswer(i -> i.getArgument(0));
        return p;
    }

    private Produit circuit() {
        Produit p = activite();
        p.setCategorie(CategorieProduit.CIRCUIT);
        p.setDureeMinutes(null);
        p.setDureeJours(2);
        EtapeCircuit e = new EtapeCircuit();
        e.setNumeroJour(1);
        e.setOrdre(1);
        e.setLieu("Carthage");
        p.ajouterEtape(e);
        return p;
    }

    private OffreProduit offre(StatutPublication statutProduit) {
        Produit p = activite();
        p.setStatut(statutProduit);
        OffreProduit o = new OffreProduit();
        o.setTitre("Offre Tunis");
        o.setDescription("Description");
        o.setPrixGlobal(BigDecimal.TEN);
        o.setDateDebut(LocalDate.of(2026, 6, 1));
        o.setDateFin(LocalDate.of(2026, 6, 10));
        o.setProprietaireId(5L);
        o.ajouterProduit(p);
        ReflectionTestUtils.setField(o, "idOffre", 7L);
        when(offres.findById(7L)).thenReturn(Optional.of(o));
        when(offres.save(any(OffreProduit.class))).thenAnswer(i -> i.getArgument(0));
        return o;
    }

    private ProductEvent unEvenement() {
        ArgumentCaptor<Object> capteur = ArgumentCaptor.forClass(Object.class);
        verify(bus, times(1)).publishEvent(capteur.capture());
        return assertInstanceOf(ProductEvent.class, capteur.getValue());
    }

    @Test
    void soumissionActiviteEmetProductSubmittedVersLesAdministrateurs() {
        activite();
        produitService.soumettreValidation(12L);
        ProductEvent e = unEvenement();
        assertEquals(ProductEventType.PRODUCT_SUBMITTED, e.eventType());
        assertEquals("PRODUCT", e.resourceType());
        assertEquals(12L, e.resourceId());
        assertEquals("Visite", e.resourceTitle());
        assertEquals(CategorieProduit.ACTIVITE, e.category());
        assertEquals(5L, e.senderId());
        assertNull(e.recipientId());
        assertEquals("ADMIN", e.recipientRole());
        assertEquals(StatutPublication.EN_ATTENTE, e.status());
        assertEquals("PRODUCT:12", e.cleKafka());
        assertEquals("MS2", e.source());
        assertEquals(1, e.schemaVersion());
    }

    @Test
    void soumissionCircuitReutiliseLeMemeEvenementProduit() {
        circuit();
        produitService.soumettreValidation(12L);
        ProductEvent e = unEvenement();
        assertEquals(ProductEventType.PRODUCT_SUBMITTED, e.eventType());
        assertEquals(CategorieProduit.CIRCUIT, e.category());
    }

    @Test
    void acceptationEmetProductPublishedVersLeProprietaire() {
        Produit p = activite();
        p.setStatut(StatutPublication.EN_ATTENTE);
        produitService.accepterPublication(12L, 1L);
        ProductEvent e = unEvenement();
        assertEquals(ProductEventType.PRODUCT_PUBLISHED, e.eventType());
        assertEquals(1L, e.senderId());
        assertEquals(5L, e.recipientId());
        assertEquals("PRESTATAIRE", e.recipientRole());
        assertEquals(StatutPublication.PUBLIEE, e.status());
        assertNull(e.refusalReason());
    }

    @Test
    void refusEmetProductRefusedAvecLeMotif() {
        Produit p = activite();
        p.setStatut(StatutPublication.EN_ATTENTE);
        produitService.refuserPublication(12L, 1L, "Photos manquantes");
        ProductEvent e = unEvenement();
        assertEquals(ProductEventType.PRODUCT_REFUSED, e.eventType());
        assertEquals(5L, e.recipientId());
        assertEquals("Photos manquantes", e.refusalReason());
        assertEquals(StatutPublication.REFUSEE, e.status());
    }

    @Test
    void offreSoumiseAcceptee_et_refusee() {
        OffreProduit o = offre(StatutPublication.PUBLIEE);
        offreService.soumettreValidation(7L);
        offreService.accepterPublication(7L, 1L);
        o.setStatut(StatutPublication.EN_ATTENTE);
        offreService.refuserPublication(7L, 1L, "Dates a revoir");
        ArgumentCaptor<Object> capteur = ArgumentCaptor.forClass(Object.class);
        verify(bus, times(3)).publishEvent(capteur.capture());
        ProductEvent soumise = (ProductEvent) capteur.getAllValues().get(0);
        ProductEvent publiee = (ProductEvent) capteur.getAllValues().get(1);
        ProductEvent refusee = (ProductEvent) capteur.getAllValues().get(2);
        assertEquals(ProductEventType.OFFER_SUBMITTED, soumise.eventType());
        assertEquals("OFFER:7", soumise.cleKafka());
        assertEquals("ADMIN", soumise.recipientRole());
        assertNull(soumise.category());
        assertEquals(ProductEventType.OFFER_PUBLISHED, publiee.eventType());
        assertEquals(5L, publiee.recipientId());
        assertEquals(ProductEventType.OFFER_REFUSED, refusee.eventType());
        assertEquals("Dates a revoir", refusee.refusalReason());
    }

    @Test
    void aucunEvenementPourBrouillonDuplicationArchivageEtLecture() {
        activite();
        produitService.creerProduit(activite(), 5L);
        produitService.dupliquerProduit(12L, 5L);
        produitService.archiverProduit(12L);
        produitService.consulterPublications();
        produitService.consulterParProprietaire(5L);
        verifyNoInteractions(bus);
    }

    @Test
    void aucunEvenementPourUneOperationInvalide() {
        Produit p = activite();
        // acceptation d'un brouillon (pas EN_ATTENTE) : refusee, rien n'est emis
        assertThrows(IllegalStateException.class, () -> produitService.accepterPublication(12L, 1L));
        assertThrows(IllegalStateException.class, () -> produitService.refuserPublication(12L, 1L, "x"));
        // refus sans motif
        p.setStatut(StatutPublication.EN_ATTENTE);
        assertThrows(IllegalArgumentException.class, () -> produitService.refuserPublication(12L, 1L, " "));
        // produit incomplet : soumission refusee
        p.setStatut(StatutPublication.BROUILLON);
        p.setDescription(null);
        assertThrows(IllegalArgumentException.class, () -> produitService.soumettreValidation(12L));
        verifyNoInteractions(bus);
    }

    @Test
    void uneMemeTransitionRepeteeNEmetQuUnSeulEvenement() {
        activite();
        produitService.soumettreValidation(12L);
        assertThrows(IllegalStateException.class, () -> produitService.soumettreValidation(12L));
        verify(bus, times(1)).publishEvent(any(Object.class));
    }

    @Test
    void publicationDirecteParAdministrateurNeNotifiePersonne() {
        Produit p = activite();
        p.setCreatedBy(1L);
        p.setProprietaireId(1L);
        produitService.publierDirectement(12L, 1L);
        assertEquals(StatutPublication.PUBLIEE, p.getStatut());
        verifyNoInteractions(bus);
    }
}
