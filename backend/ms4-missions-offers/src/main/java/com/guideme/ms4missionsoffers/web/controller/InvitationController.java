package com.guideme.ms4missionsoffers.web.controller;

import com.guideme.ms4missionsoffers.domain.Invitation;
import com.guideme.ms4missionsoffers.service.InvitationService;
import com.guideme.ms4missionsoffers.web.AccesMs4;
import com.guideme.ms4missionsoffers.web.dto.InvitationDemande;
import com.guideme.ms4missionsoffers.web.dto.CandidatureDemande;
import com.guideme.ms4missionsoffers.domain.TypePrestation;
import com.guideme.ms4missionsoffers.web.dto.NegociationDemande;
import com.guideme.ms4missionsoffers.web.dto.InvitationReponse;
import com.guideme.ms4missionsoffers.web.dto.ModificationInvitationDemande;
import com.guideme.ms4missionsoffers.web.dto.ReponseInvitationDemande;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import com.guideme.ms4missionsoffers.service.MissionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.List;

@RestController
@Tag(name = "Invitations")
@SecurityRequirement(name = "jwt")
@RequestMapping("/api/invitations")
public class InvitationController {
    private final InvitationService service;
    private final AccesMs4 acces;
    private final MissionService missions;

    public InvitationController(InvitationService service, MissionService missions, AccesMs4 acces) {
        this.service = service;
        this.missions = missions;
        this.acces = acces;
    }

    @Operation(summary = "Lister les invitations visibles")
    @GetMapping
    public List<InvitationReponse> lister(@RequestParam(required = false) Long missionId) {
        var utilisateur = acces.identite();
        if (missionId != null) {
            utilisateur.agence(missions.rechercher(missionId).getCreateurId());
            return service.parMission(missionId).stream().map(InvitationReponse::de).toList();
        }
        AccesMs4.exiger(utilisateur.agence() || utilisateur.professionnel());
        return utilisateur.agence() ? service.lister().stream().filter(i -> visible(utilisateur, i)).map(InvitationReponse::de).toList()
                : service.boiteDeReception(utilisateur.id()).stream().map(InvitationReponse::de).toList();
    }

    @Operation(summary = "Consulter une invitation")
    @ApiResponse(responseCode = "404", description = "Invitation introuvable")
    @GetMapping("/{id}")
    public InvitationReponse rechercher(@PathVariable Long id) {
        var utilisateur = acces.identite();
        var invitation = service.rechercher(id);
        AccesMs4.exiger(visible(utilisateur, invitation));
        return InvitationReponse.de(invitation);
    }

    @Operation(summary = "Postuler à une mission ouverte sans invitation préalable")
    @PostMapping("/candidatures")
    public ResponseEntity<InvitationReponse> postuler(@RequestParam Long missionId, @RequestBody CandidatureDemande saisie) {
        var moi = acces.identite();
        AccesMs4.exiger(moi.professionnel());
        var dossier = service.postuler(missionId, moi.id(), TypePrestation.valueOf(moi.role()), saisie);
        return ResponseEntity.created(URI.create("/api/invitations/" + dossier.getId())).body(InvitationReponse.de(dossier));
    }

    @Operation(summary = "Inviter un professionnel")
    @ApiResponse(responseCode = "201", description = "Invitation créée", useReturnTypeSchema = true)
    @ApiResponse(responseCode = "409", description = "Invitation déjà envoyée ou mission indisponible")
    @PostMapping
    public ResponseEntity<InvitationReponse> creer(@RequestParam Long missionId, @RequestBody InvitationDemande saisie) {
        verifierAgence(missionId);
        Invitation entite = service.creer(missionId, saisie);
        return ResponseEntity.created(URI.create("/api/invitations/" + entite.getId())).body(InvitationReponse.de(entite));
    }

    @Operation(summary = "Modifier le message d’une invitation")
    @PutMapping("/{id}")
    public InvitationReponse modifier(@PathVariable Long id, @RequestBody ModificationInvitationDemande saisie) {
        verifierAgenceInvitation(id);
        return InvitationReponse.de(service.modifier(id, saisie));
    }

    @Operation(summary = "Inviter le professionnel depuis une offre publiée")
    @ApiResponse(responseCode = "201", description = "Invitation créée", useReturnTypeSchema = true)
    @PostMapping("/depuis-offre")
    public ResponseEntity<InvitationReponse> creerDepuisOffre(@RequestParam Long missionId, @RequestParam Long offreId,
            @RequestParam(required = false) java.math.BigDecimal tarif) {
        verifierAgence(missionId);
        Invitation invitation = service.creerDepuisOffre(missionId, offreId, tarif);
        return ResponseEntity.created(URI.create("/api/invitations/" + invitation.getId())).body(InvitationReponse.de(invitation));
    }

    @Operation(summary = "Supprimer une invitation en attente")
    @ApiResponse(responseCode = "204", description = "Invitation supprimée")
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        verifierAgenceInvitation(id);
        service.supprimer(id);
        return ResponseEntity.noContent().build();
    }

    @Operation(summary = "Consulter ses invitations reçues")
    @GetMapping("/notifications")
    public List<InvitationReponse> notifications(@RequestParam(required = false) Long professionnelId) {
        var utilisateur = acces.identite();
        AccesMs4.exiger(utilisateur.professionnel() && (professionnelId == null || utilisateur.est(professionnelId)));
        return service.boiteDeReception(utilisateur.id()).stream().map(InvitationReponse::de).toList();
    }

    @Operation(summary = "Inviter les professionnels dont les offres correspondent")
    @ApiResponse(responseCode = "201", description = "Invitations créées", useReturnTypeSchema = true)
    @PostMapping("/automatiques")
    public ResponseEntity<List<InvitationReponse>> inviterAutomatiquement(@RequestParam Long missionId) {
        verifierAgence(missionId);
        return ResponseEntity.status(201).body(service.inviterAutomatiquement(missionId).stream().map(InvitationReponse::de).toList());
    }

    @Operation(summary = "Accepter avec un tarif ou refuser une invitation")
    @ApiResponse(responseCode = "400", description = "Réponse ou tarif invalide")
    @PostMapping("/{id}/reponse")
    public InvitationReponse repondre(@PathVariable Long id, @RequestBody ReponseInvitationDemande saisie) {
        acces.identite().professionnel(service.rechercher(id).getPrestataireId());
        return InvitationReponse.de(service.repondre(id, saisie));
    }

    @PostMapping("/{id}/negociation")
    public InvitationReponse negocier(@PathVariable Long id, @RequestBody NegociationDemande demande) {
        var utilisateur = acces.identite();
        AccesMs4.exiger(visible(utilisateur, service.rechercher(id)));
        return InvitationReponse.de(service.negocier(id, utilisateur.agence(), demande));
    }

    @Operation(summary = "Retenir un professionnel")
    @ApiResponse(responseCode = "409", description = "Invitation non sélectionnable ou places épuisées")
    @PostMapping("/{id}/selection")
    public InvitationReponse selectionner(@PathVariable Long id) {
        verifierAgenceInvitation(id);
        return InvitationReponse.de(service.selectionner(id));
    }

    private void verifierAgence(Long missionId) {
        acces.identite().agence(missions.rechercher(missionId).getCreateurId());
    }

    private void verifierAgenceInvitation(Long id) {
        acces.identite().agence(service.rechercher(id).getMission().getCreateurId());
    }

    private boolean visible(AccesMs4.Identite utilisateur, Invitation invitation) {
        return utilisateur.agence() && utilisateur.est(invitation.getMission().getCreateurId())
                || utilisateur.professionnel() && utilisateur.est(invitation.getPrestataireId());
    }
}
