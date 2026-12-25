package com.guidini.ms2.web.controller;

import org.springframework.format.annotation.DateTimeFormat;
import java.time.LocalDate;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.guidini.ms2.domain.*;
import com.guidini.ms2.web.dto.*;
import com.guidini.ms2.service.CataloguePublicService;
import com.guidini.ms2.service.ProduitService;
import com.guidini.ms2.service.VerificationAgence;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import java.util.List;

@RestController
@Tag(name = "Produits", description = "Catalogue des produits et activites touristiques")
@RequestMapping("/api/produits")
@Transactional
public class ProduitController {
    private final ProduitService service;
    private final VerificationAgence verificationAgence;
    private final CataloguePublicService catalogue;

    public ProduitController(ProduitService service, VerificationAgence verificationAgence, CataloguePublicService catalogue) {
        this.catalogue = catalogue;
        this.service = service;
        this.verificationAgence = verificationAgence;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<ProduitPublic> consulterPublications() {
        return service.consulterPublications().stream().map(ProduitPublic::de).toList();
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public ProduitPublic consulterPublication(@PathVariable Long id) {
        return ProduitPublic.de(service.consulterPublication(id));
    }

    @GetMapping("/mes-publications")
    @Transactional(readOnly = true)
    public List<Produit> consulterMesPublications(HttpServletRequest request) {
        return ChargementReponse.produits(service.consulterParProprietaire(
                AccesUtilisateur.gestionnaire(request)));
    }

    @PatchMapping("/{id}/date")
    @Transactional
    public Produit fixerDate(@PathVariable Long id,
                             @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate date,
                             HttpServletRequest request) {
        AccesUtilisateur.administrateur(request);
        return ChargementReponse.produit(service.fixerDate(id, date));
    }

    @GetMapping("/gestion")
    @Transactional(readOnly = true)
    public List<Produit> consulterTout(HttpServletRequest request) {
        AccesUtilisateur.administrateur(request);
        return ChargementReponse.produits(service.consulterTout());
    }

    @GetMapping("/demandes-publication")
    @Transactional(readOnly = true)
    public List<Produit> consulterDemandes(HttpServletRequest request) {
        AccesUtilisateur.administrateur(request);
        return ChargementReponse.produits(service.consulterDemandesPublication());
    }

    @GetMapping("/{id}/gestion")
    @Transactional(readOnly = true)
    public Produit consulterPourGestion(@PathVariable Long id, HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.produit(service.consulterProduit(id));
    }

    @PostMapping
    public ResponseEntity<Produit> creer(@RequestBody Produit donnees, HttpServletRequest request) {
        Produit cree = service.creerProduit(donnees, auteur(request));
        return reponseCreation(cree);
    }

    @PutMapping("/{id}")
    public Produit modifier(@PathVariable Long id, @RequestBody Produit donnees,
            HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.produit(service.modifierProduit(id, donnees, AccesUtilisateur.estAdmin(request)));
    }

    @PutMapping("/{id}/complet")
    public Produit modifierAvecEtapes(@PathVariable Long id, @RequestBody Produit donnees,
            HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.produit(service.modifierAvecEtapes(id, donnees, AccesUtilisateur.estAdmin(request)));
    }

    @PostMapping("/{id}/dupliquer")
    public ResponseEntity<Produit> dupliquer(@PathVariable Long id, HttpServletRequest request) {
        verifierAcces(id, request);
        return reponseCreation(service.dupliquerProduit(id, auteur(request)));
    }

    @PatchMapping("/{id}/archiver")
    public Produit archiver(@PathVariable Long id, HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.produit(service.archiverProduit(id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id, HttpServletRequest request) {
        verifierAcces(id, request);
        service.supprimerProduit(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/soumettre")
    public Produit soumettre(@PathVariable Long id, HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.produit(service.soumettreValidation(id));
    }

    @PostMapping("/{id}/accepter")
    public Produit accepter(@PathVariable Long id, HttpServletRequest request) {
        return ChargementReponse.produit(service.accepterPublication(id,
                AccesUtilisateur.administrateur(request)));
    }

    @PostMapping("/{id}/refuser")
    public Produit refuser(@PathVariable Long id, @RequestParam String motif,
            HttpServletRequest request) {
        return ChargementReponse.produit(service.refuserPublication(id,
                AccesUtilisateur.administrateur(request), motif));
    }

    @PostMapping("/{id}/publier")
    public Produit publierDirectement(@PathVariable Long id, HttpServletRequest request) {
        return ChargementReponse.produit(service.publierDirectement(id,
                AccesUtilisateur.administrateur(request)));
    }

    private void verifierAcces(Long id, HttpServletRequest request) {
        AccesUtilisateur.gestionnaire(request);
        AccesUtilisateur.proprietaire(request, service.consulterProduit(id).getProprietaireId());
    }

    private ResponseEntity<Produit> reponseCreation(Produit cree) {
        return ResponseEntity.created(ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/produits/{id}/gestion").buildAndExpand(cree.getIdProduit()).toUri())
                .body(ChargementReponse.produit(cree));
    }

    @GetMapping("/recherche")
    @Transactional(readOnly = true)
    public PagePublique<ProduitPublic> rechercher(@ModelAttribute RechercheCatalogue recherche) {
        return catalogue.produits(recherche);
    }

    @GetMapping("/categorie/{categorie}")
    @Transactional(readOnly = true)
    public List<ProduitPublic> filtrer(@PathVariable CategorieProduit categorie) {
        return service.filtrerParCategorie(categorie).stream().map(ProduitPublic::de).toList();
    }

    /** Auteur d'une creation : un prestataire doit etre une agence active dans MS1. */
    private Long auteur(HttpServletRequest request) {
        Long id = AccesUtilisateur.gestionnaire(request);
        if (!AccesUtilisateur.estAdmin(request)) {
            verificationAgence.verifier(id);
        }
        return id;
    }
}
