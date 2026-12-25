package com.guidini.ms2.web.controller;

import io.swagger.v3.oas.annotations.tags.Tag;
import com.guidini.ms2.domain.*;
import com.guidini.ms2.web.dto.*;
import com.guidini.ms2.service.CataloguePublicService;
import com.guidini.ms2.service.OffreProduitService;
import com.guidini.ms2.service.VerificationAgence;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;
import java.util.List;

@RestController
@Tag(name = "Offres touristiques", description = "Offres touristiques regroupant des produits")
@RequestMapping("/api/offresTouristiques")
@Transactional
public class OffreController {
    private final OffreProduitService service;
    private final VerificationAgence verificationAgence;
    private final CataloguePublicService catalogue;

    public OffreController(OffreProduitService service, VerificationAgence verificationAgence, CataloguePublicService catalogue) {
        this.catalogue = catalogue;
        this.service = service;
        this.verificationAgence = verificationAgence;
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<OffreProduitPublic> consulterPublications() {
        return service.consulterPublications().stream().map(OffreProduitPublic::de).toList();
    }

    @GetMapping("/{id}")
    @Transactional(readOnly = true)
    public OffreProduitPublic consulterPublication(@PathVariable Long id) {
        return OffreProduitPublic.de(service.consulterPublication(id));
    }

    @GetMapping("/recherche")
    public PagePublique<OffreProduitPublic> rechercher(@ModelAttribute RechercheCatalogue recherche) {
        return catalogue.offres(recherche);
    }

    @GetMapping("/mes-publications")
    @Transactional(readOnly = true)
    public List<OffreProduit> consulterMesPublications(HttpServletRequest request) {
        return ChargementReponse.offres(service.consulterParProprietaire(
                AccesUtilisateur.gestionnaire(request)));
    }

    @GetMapping("/gestion")
    @Transactional(readOnly = true)
    public List<OffreProduit> consulterTout(HttpServletRequest request) {
        AccesUtilisateur.administrateur(request);
        return ChargementReponse.offres(service.consulterTout());
    }

    @GetMapping("/demandes-publication")
    @Transactional(readOnly = true)
    public List<OffreProduit> consulterDemandes(HttpServletRequest request) {
        AccesUtilisateur.administrateur(request);
        return ChargementReponse.offres(service.consulterDemandesPublication());
    }

    @GetMapping("/{id}/gestion")
    @Transactional(readOnly = true)
    public OffreProduit consulterPourGestion(@PathVariable Long id, HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.offre(service.consulterOffre(id));
    }

    @PostMapping
    public ResponseEntity<OffreProduit> creer(@RequestBody OffreProduit donnees, HttpServletRequest request) {
        OffreProduit cree = service.creerOffre(donnees, auteur(request));
        return reponseCreation(cree);
    }

    @PutMapping("/{id}")
    public OffreProduit modifier(@PathVariable Long id, @RequestBody OffreProduit donnees,
            HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.offre(service.modifierOffre(id, donnees, AccesUtilisateur.estAdmin(request)));
    }

    @PostMapping("/{id}/dupliquer")
    public ResponseEntity<OffreProduit> dupliquer(@PathVariable Long id, HttpServletRequest request) {
        verifierAcces(id, request);
        return reponseCreation(service.dupliquerOffre(id, auteur(request)));
    }

    @PatchMapping("/{id}/archiver")
    public OffreProduit archiver(@PathVariable Long id, HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.offre(service.archiverOffre(id));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id, HttpServletRequest request) {
        verifierAcces(id, request);
        service.supprimerOffre(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/soumettre")
    public OffreProduit soumettre(@PathVariable Long id, HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.offre(service.soumettreValidation(id));
    }

    @PostMapping("/{id}/accepter")
    public OffreProduit accepter(@PathVariable Long id, HttpServletRequest request) {
        return ChargementReponse.offre(service.accepterPublication(id,
                AccesUtilisateur.administrateur(request)));
    }

    @PostMapping("/{id}/refuser")
    public OffreProduit refuser(@PathVariable Long id, @RequestParam String motif,
            HttpServletRequest request) {
        return ChargementReponse.offre(service.refuserPublication(id,
                AccesUtilisateur.administrateur(request), motif));
    }

    @PostMapping("/{id}/publier")
    public OffreProduit publierDirectement(@PathVariable Long id, HttpServletRequest request) {
        return ChargementReponse.offre(service.publierDirectement(id,
                AccesUtilisateur.administrateur(request)));
    }

    private void verifierAcces(Long id, HttpServletRequest request) {
        AccesUtilisateur.gestionnaire(request);
        AccesUtilisateur.proprietaire(request, service.consulterOffre(id).getProprietaireId());
    }

    private ResponseEntity<OffreProduit> reponseCreation(OffreProduit cree) {
        return ResponseEntity.created(ServletUriComponentsBuilder.fromCurrentContextPath()
                .path("/api/offresTouristiques/{id}/gestion").buildAndExpand(cree.getIdOffre()).toUri())
                .body(ChargementReponse.offre(cree));
    }

    @PostMapping("/{id}/produits/{idProduit}")
    public OffreProduit ajouterProduit(@PathVariable Long id, @PathVariable Long idProduit,
            HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.offre(service.ajouterProduit(id, idProduit));
    }

    @DeleteMapping("/{id}/produits/{idProduit}")
    public OffreProduit retirerProduit(@PathVariable Long id, @PathVariable Long idProduit,
            HttpServletRequest request) {
        verifierAcces(id, request);
        return ChargementReponse.offre(service.retirerProduit(id, idProduit));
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
