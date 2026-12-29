package com.guidini.ms2.service;

import com.guidini.ms2.domain.*;
import com.guidini.ms2.repository.*;
import org.junit.jupiter.api.Test;
import java.math.BigDecimal;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ServicesTest {
    private Produit activite() {
        Produit p = new Produit();
        p.setCategorie(CategorieProduit.ACTIVITE);
        p.setTitre("Visite");
        p.setDescription("Visite guidee");
        p.setDestination("Tunis");
        p.setPrixAdulte(new BigDecimal("30.00"));
        p.setCapaciteMax(10);
        p.setDureeMinutes(60);
        return p;
    }

    @Test
    void suppressionReserveeAuxBrouillonsRefusesOuArchivesHorsOffre() {
        ProduitRepository repo = mock(ProduitRepository.class);
        Produit p = activite();
        when(repo.findById(1L)).thenReturn(Optional.of(p));
        ProduitService service = new ProduitService(repo, mock(org.springframework.context.ApplicationEventPublisher.class));
        p.setStatut(StatutPublication.PUBLIEE);
        assertThrows(IllegalStateException.class, () -> service.supprimerProduit(1L));
        p.setStatut(StatutPublication.EN_ATTENTE);
        assertThrows(IllegalStateException.class, () -> service.supprimerProduit(1L));
        p.setStatut(StatutPublication.ARCHIVEE);
        when(repo.compterOffresIncluant(1L)).thenReturn(1L);
        assertThrows(IllegalStateException.class, () -> service.supprimerProduit(1L));
        verify(repo, never()).delete(any(Produit.class));
        when(repo.compterOffresIncluant(1L)).thenReturn(0L);
        service.supprimerProduit(1L);
        verify(repo).delete(p);
    }

    @Test
    void suppressionOffreInterditeSiPubliee() {
        OffreProduitRepository repo = mock(OffreProduitRepository.class);
        OffreProduit o = new OffreProduit();
        o.setStatut(StatutPublication.PUBLIEE);
        when(repo.findById(1L)).thenReturn(Optional.of(o));
        OffreProduitService service = new OffreProduitService(repo, mock(ProduitRepository.class),
                mock(org.springframework.context.ApplicationEventPublisher.class));
        assertThrows(IllegalStateException.class, () -> service.supprimerOffre(1L));
        o.setStatut(StatutPublication.BROUILLON);
        service.supprimerOffre(1L);
        verify(repo).delete(o);
    }

    @Test
    void offrePublieeModifiableParLAdministrateurSeulement() {
        OffreProduitRepository repo = mock(OffreProduitRepository.class);
        ProduitRepository produits = mock(ProduitRepository.class);
        Produit ancien = activite(), nouveau = activite(), brouillon = activite();
        ancien.setIdProduit(1L); nouveau.setIdProduit(2L); brouillon.setIdProduit(3L);
        ancien.setStatut(StatutPublication.PUBLIEE);
        nouveau.setStatut(StatutPublication.PUBLIEE);
        when(produits.findById(2L)).thenReturn(Optional.of(nouveau));
        when(produits.findById(3L)).thenReturn(Optional.of(brouillon));
        OffreProduit o = offre("Offre", ancien);
        o.setStatut(StatutPublication.PUBLIEE);
        when(repo.findById(1L)).thenReturn(Optional.of(o));
        when(repo.save(any(OffreProduit.class))).thenAnswer(i -> i.getArgument(0));
        OffreProduitService service = new OffreProduitService(repo, produits,
                mock(org.springframework.context.ApplicationEventPublisher.class));

        assertThrows(IllegalStateException.class, () -> service.modifierOffre(1L, offre("Prestataire", ancien), false));
        assertEquals("Offre", o.getTitre());

        service.modifierOffre(1L, offre("Corrigee", nouveau), true);
        assertEquals(StatutPublication.PUBLIEE, o.getStatut());
        assertEquals("Corrigee", o.getTitre());
        assertEquals(java.util.List.of(2L), o.getProduits().stream().map(Produit::getIdProduit).toList());

        assertThrows(RuntimeException.class, () -> service.modifierOffre(1L, offre("Non publie", brouillon), true));
        assertThrows(RuntimeException.class, () -> service.modifierOffre(1L, offre("Vide"), true));
    }

    @Test
    void offreArchiveeRemiseEnLigneParLAdministrateur() {
        OffreProduitRepository repo = mock(OffreProduitRepository.class);
        Produit inclus = activite();
        inclus.setStatut(StatutPublication.PUBLIEE);
        OffreProduit o = offre("Offre", inclus);
        o.setCreatedBy(2L);
        o.setProprietaireId(2L);
        o.setStatut(StatutPublication.ARCHIVEE);
        when(repo.findById(1L)).thenReturn(Optional.of(o));
        when(repo.save(any(OffreProduit.class))).thenAnswer(i -> i.getArgument(0));
        OffreProduitService service = new OffreProduitService(repo, mock(ProduitRepository.class),
                mock(org.springframework.context.ApplicationEventPublisher.class));

        // Offre d'un prestataire jamais validee : refus.
        assertThrows(IllegalArgumentException.class, () -> service.publierDirectement(1L, 9L));
        o.setValidatedBy(9L);
        // Un produit inclus n'est plus publie : refus.
        inclus.setStatut(StatutPublication.ARCHIVEE);
        assertThrows(IllegalArgumentException.class, () -> service.publierDirectement(1L, 9L));
        assertEquals(StatutPublication.ARCHIVEE, o.getStatut());
        inclus.setStatut(StatutPublication.PUBLIEE);
        service.publierDirectement(1L, 9L);
        assertEquals(StatutPublication.PUBLIEE, o.getStatut());
    }

    private OffreProduit offre(String titre, Produit... produits) {
        OffreProduit o = new OffreProduit();
        o.setTitre(titre);
        o.setDescription("Description");
        o.setPrixGlobal(new BigDecimal("50.00"));
        o.setDateDebut(java.time.LocalDate.of(2026, 12, 25));
        o.setDateFin(java.time.LocalDate.of(2026, 12, 31));
        for (Produit p : produits) o.ajouterProduit(p);
        return o;
    }

    @Test
    void soumissionPuisAcceptationEtModificationInterdite() {
        ProduitRepository repo = mock(ProduitRepository.class);
        Produit p = activite();
        when(repo.findById(1L)).thenReturn(Optional.of(p));
        when(repo.save(any(Produit.class))).thenAnswer(i -> i.getArgument(0));
        ProduitService service = new ProduitService(repo, mock(org.springframework.context.ApplicationEventPublisher.class));
        assertThrows(IllegalStateException.class, () -> service.accepterPublication(1L, 9L));
        service.soumettreValidation(1L);
        assertEquals(StatutPublication.EN_ATTENTE, p.getStatut());
        service.accepterPublication(1L, 9L);
        assertEquals(StatutPublication.PUBLIEE, p.getStatut());
        assertEquals(9L, p.getValidatedBy());
        assertThrows(IllegalStateException.class, () -> service.modifierProduit(1L, activite()));
        // L'administrateur peut le corriger : il reste publie.
        service.modifierProduit(1L, activite(), true);
        assertEquals(StatutPublication.PUBLIEE, p.getStatut());
        // Archive puis remis en ligne par l'administrateur.
        service.archiverProduit(1L);
        service.publierDirectement(1L, 9L);
        assertEquals(StatutPublication.PUBLIEE, p.getStatut());
    }

    @Test
    void refusExigeUnMotifEtPermetUneNouvelleSoumission() {
        ProduitRepository repo = mock(ProduitRepository.class);
        Produit p = activite();
        p.setStatut(StatutPublication.EN_ATTENTE);
        when(repo.findById(1L)).thenReturn(Optional.of(p));
        when(repo.save(any(Produit.class))).thenAnswer(i -> i.getArgument(0));
        ProduitService service = new ProduitService(repo, mock(org.springframework.context.ApplicationEventPublisher.class));
        assertThrows(IllegalArgumentException.class, () -> service.refuserPublication(1L, 9L, " "));
        service.refuserPublication(1L, 9L, "Description a preciser");
        assertEquals(StatutPublication.REFUSEE, p.getStatut());
        service.soumettreValidation(1L);
        assertNull(p.getMotifRefus());
        assertNull(p.getValidatedBy());
    }

    @Test
    void creationIgnoreIdentiteStatutEtAuditFournis() {
        ProduitRepository repo = mock(ProduitRepository.class);
        when(repo.save(any(Produit.class))).thenAnswer(i -> i.getArgument(0));
        Produit donnees = activite();
        donnees.setIdProduit(50L);
        donnees.setStatut(StatutPublication.PUBLIEE);
        donnees.setValidatedBy(99L);
        Produit cree = new ProduitService(repo, mock(org.springframework.context.ApplicationEventPublisher.class)).creerProduit(donnees, 2L);
        assertNull(cree.getIdProduit());
        assertNull(cree.getValidatedBy());
        assertEquals(StatutPublication.BROUILLON, cree.getStatut());
        assertEquals(2L, cree.getProprietaireId());
    }

    @Test
    void duplicationCircuitCopieLesEtapesSansLeursIdentifiants() {
        ProduitRepository repo = mock(ProduitRepository.class);
        Produit source = activite();
        source.setCategorie(CategorieProduit.CIRCUIT);
        source.setDureeJours(1);
        EtapeCircuit etape = new EtapeCircuit();
        etape.setIdEtape(7L);
        etape.setNumeroJour(1);
        etape.setOrdre(1);
        etape.setLieu("Medina");
        source.ajouterEtape(etape);
        when(repo.findById(1L)).thenReturn(Optional.of(source));
        when(repo.save(any(Produit.class))).thenAnswer(i -> i.getArgument(0));
        Produit copie = new ProduitService(repo, mock(org.springframework.context.ApplicationEventPublisher.class)).dupliquerProduit(1L, 2L);
        assertNotSame(etape, copie.getEtapes().get(0));
        assertNull(copie.getEtapes().get(0).getIdEtape());
        assertSame(copie, copie.getEtapes().get(0).getProduit());
        assertSame(source, etape.getProduit());
    }

    @Test
    void validationRejetteCapacitesEtDatesIncoherentes() {
        Produit p = activite();
        p.setCapaciteMin(20);
        assertThrows(IllegalArgumentException.class, () -> ValidationMetier.produit(p, false));
        OffreProduit o = new OffreProduit();
        o.setDateDebut(java.time.LocalDate.of(2026, 6, 10));
        o.setDateFin(java.time.LocalDate.of(2026, 6, 1));
        assertThrows(IllegalArgumentException.class, () -> ValidationMetier.offre(o, false));
    }

    @Test
    void offreNePeutPasPublierUnProduitBrouillon() {
        OffreProduitRepository repo = mock(OffreProduitRepository.class);
        OffreProduit o = new OffreProduit();
        o.setTitre("Offre");
        o.setDescription("Description");
        o.setPrixGlobal(BigDecimal.TEN);
        o.setDateDebut(java.time.LocalDate.of(2026, 6, 1));
        o.setDateFin(java.time.LocalDate.of(2026, 6, 10));
        o.ajouterProduit(activite());
        when(repo.findById(1L)).thenReturn(Optional.of(o));
        OffreProduitService service = new OffreProduitService(repo, mock(ProduitRepository.class), mock(org.springframework.context.ApplicationEventPublisher.class));
        assertThrows(IllegalArgumentException.class, () -> service.soumettreValidation(1L));
    }

    @Test
    void etapeNePeutPasEtreAjouteeAUneActivite() {
        ProduitRepository produits = mock(ProduitRepository.class);
        when(produits.findById(1L)).thenReturn(Optional.of(activite()));
        EtapeCircuitRepository etapes = mock(EtapeCircuitRepository.class);
        EtapeCircuitService service = new EtapeCircuitService(etapes, produits);
        assertThrows(IllegalArgumentException.class, () -> service.ajouterEtape(1L, new EtapeCircuit()));
        verify(etapes, never()).save(any());
    }
}
