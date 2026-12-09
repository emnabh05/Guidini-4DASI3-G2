package com.guideme.ms4missionsoffers.web.controller;

import com.guideme.ms4missionsoffers.domain.OffrePrestation;
import com.guideme.ms4missionsoffers.service.OffrePrestationService;
import com.guideme.ms4missionsoffers.web.AccesMs4;
import com.guideme.ms4missionsoffers.web.dto.OffreDemande;
import com.guideme.ms4missionsoffers.web.dto.OffreReponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.guideme.ms4missionsoffers.domain.StatutOffre;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

@RestController
@Tag(name = "Offres de prestation")
@SecurityRequirement(name = "jwt")
@RequestMapping("/api/offres")
public class OffrePrestationController {
    private final OffrePrestationService service;
    private final AccesMs4 acces;

    public OffrePrestationController(OffrePrestationService service, AccesMs4 acces) {
        this.service = service;
        this.acces = acces;
    }

    @Operation(summary = "Lister les offres visibles")
    @GetMapping
    public List<OffreReponse> lister() {
        var utilisateur = acces.identite();
        AccesMs4.exiger(utilisateur.agence() || utilisateur.professionnel());
        return service.lister().stream().filter(offre -> visible(utilisateur, offre)).map(OffreReponse::de).toList();
    }

    @Operation(summary = "Consulter une offre")
    @ApiResponse(responseCode = "404", description = "Offre introuvable")
    @GetMapping("/{id}")
    public OffreReponse rechercher(@PathVariable Long id) {
        var utilisateur = acces.identite();
        var offre = service.rechercher(id);
        AccesMs4.exiger(visible(utilisateur, offre));
        return OffreReponse.de(offre);
    }

    @Operation(summary = "Publier une offre")
    @ApiResponse(responseCode = "201", description = "Offre publiée", useReturnTypeSchema = true)
    @ApiResponse(responseCode = "400", description = "Données d’offre invalides")
    @PostMapping
    public ResponseEntity<OffreReponse> creer(@RequestBody OffreDemande saisie) {
        var utilisateur = acces.identite();
        verifierType(utilisateur, saisie);
        var entite = service.creer(saisie, utilisateur.id());
        return ResponseEntity.created(URI.create("/api/offres/" + entite.getId())).body(OffreReponse.de(entite));
    }

    @Operation(summary = "Modifier son offre")
    @PutMapping("/{id}")
    public OffreReponse modifier(@PathVariable Long id, @RequestBody OffreDemande saisie) {
        var utilisateur = acces.identite();
        utilisateur.professionnel(service.rechercher(id).getPrestataireId());
        verifierType(utilisateur, saisie);
        return OffreReponse.de(service.modifier(id, saisie));
    }

    @Operation(summary = "Supprimer son offre")
    @ApiResponse(responseCode = "204", description = "Offre supprimée")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        acces.identite().professionnel(service.rechercher(id).getPrestataireId());
        service.supprimer(id);
        return ResponseEntity.noContent().build();
    }

    private void verifierType(AccesMs4.Identite utilisateur, OffreDemande saisie) {
        AccesMs4.exiger(utilisateur.professionnel());
        if (saisie.typePrestation() != null) {
            AccesMs4.exiger(utilisateur.role().equals(saisie.typePrestation().name()));
        }
    }

    private boolean visible(AccesMs4.Identite utilisateur, OffrePrestation offre) {
        return utilisateur.agence() && offre.getStatut() == StatutOffre.PUBLIEE
                || utilisateur.professionnel() && utilisateur.est(offre.getPrestataireId());
    }
}
