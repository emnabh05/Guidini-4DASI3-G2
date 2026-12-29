package com.guideme.ms4missionsoffers.web.controller;

import com.guideme.ms4missionsoffers.domain.Mission;
import com.guideme.ms4missionsoffers.service.MissionService;
import com.guideme.ms4missionsoffers.web.AccesMs4;
import com.guideme.ms4missionsoffers.web.dto.MissionDemande;
import com.guideme.ms4missionsoffers.web.dto.MissionReponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.guideme.ms4missionsoffers.domain.StatutMission;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

@RestController
@Tag(name = "Missions")
@SecurityRequirement(name = "jwt")
@RequestMapping("/api/missions")
public class MissionController {
    private final MissionService service;
    private final AccesMs4 acces;

    public MissionController(MissionService service, AccesMs4 acces) {
        this.service = service;
        this.acces = acces;
    }

    @Operation(summary = "Lister les missions visibles")
    @GetMapping
    public List<MissionReponse> lister() {
        var utilisateur = acces.identite();
        AccesMs4.exiger(utilisateur.agence() || utilisateur.professionnel());
        return service.lister().stream().filter(mission -> visible(utilisateur, mission)).map(MissionReponse::de).toList();
    }

    @Operation(summary = "Consulter toutes les missions en administration")
    @GetMapping("/toutes")
    public List<MissionReponse> toutes() {
        AccesMs4.exiger(acces.identite().role().equals("ADMIN"));
        return service.lister().stream().map(MissionReponse::de).toList();
    }

    @Operation(summary = "Consulter une mission")
    @ApiResponse(responseCode = "404", description = "Mission introuvable")
    @GetMapping("/{id}")
    public MissionReponse rechercher(@PathVariable Long id) {
        var utilisateur = acces.identite();
        Mission mission = service.rechercher(id);
        AccesMs4.exiger(utilisateur.role().equals("ADMIN") || visible(utilisateur, mission));
        return MissionReponse.de(mission);
    }

    @Operation(summary = "Créer une mission en brouillon")
    @ApiResponse(responseCode = "201", description = "Mission créée", useReturnTypeSchema = true)
    @ApiResponse(responseCode = "400", description = "Données de mission invalides")
    @PostMapping
    public ResponseEntity<MissionReponse> creer(@RequestBody MissionDemande saisie) {
        var utilisateur = acces.identite();
        AccesMs4.exiger(utilisateur.agence());
        Mission entite = service.creer(saisie, utilisateur.id());
        return ResponseEntity.created(URI.create("/api/missions/" + entite.getId())).body(MissionReponse.de(entite));
    }

    @Operation(summary = "Modifier une mission")
    @ApiResponse(responseCode = "409", description = "Mission non modifiable")
    @PutMapping("/{id}")
    public MissionReponse modifier(@PathVariable Long id, @RequestBody MissionDemande saisie) {
        verifierProprietaire(id);
        return MissionReponse.de(service.modifier(id, saisie));
    }

    @Operation(summary = "Supprimer un brouillon")
    @ApiResponse(responseCode = "204", description = "Brouillon supprimé")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        verifierProprietaire(id);
        service.supprimer(id);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Publier une mission")
    @ApiResponse(responseCode = "409", description = "La mission n’est pas un brouillon")
    @PostMapping("/{id}/publier")
    public MissionReponse publier(@PathVariable Long id) {
        verifierProprietaire(id);
        return MissionReponse.de(service.publier(id));
    }

    @Operation(summary = "Annuler une mission")
    @PostMapping("/{id}/annuler")
    public MissionReponse annuler(@PathVariable Long id) {
        verifierProprietaire(id);
        return MissionReponse.de(service.annuler(id));
    }

    @Operation(summary = "Terminer une mission attribuée")
    @PostMapping("/{id}/terminer")
    public MissionReponse terminer(@PathVariable Long id) {
        verifierProprietaire(id);
        return MissionReponse.de(service.terminer(id));
    }

    private void verifierProprietaire(Long id) {
        acces.identite().agence(service.rechercher(id).getCreateurId());
    }

    private boolean visible(AccesMs4.Identite utilisateur, Mission mission) {
        return utilisateur.agence() && utilisateur.est(mission.getCreateurId())
                || utilisateur.professionnel() && mission.getStatut() == StatutMission.OUVERTE;
    }
}
