package com.guideme.ms3_reservations_payments.controller;

import com.guideme.ms3_reservations_payments.dto.AnnulationRequest;
import com.guideme.ms3_reservations_payments.dto.DisponibiliteResponse;
import com.guideme.ms3_reservations_payments.dto.ParticipantsRequest;
import com.guideme.ms3_reservations_payments.dto.ReservationRequest;
import com.guideme.ms3_reservations_payments.dto.ReservationResponse;
import com.guideme.ms3_reservations_payments.dto.ReservationModificationResponse;
import com.guideme.ms3_reservations_payments.dto.BilletPublicResponse;
import com.guideme.ms3_reservations_payments.dto.DatePrelevementRequest;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import com.guideme.ms3_reservations_payments.service.ReservationService;
import com.guideme.ms3_reservations_payments.exception.ErrorResponse;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import com.guideme.ms3_reservations_payments.config.KeycloakSecurity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/reservations")
@RequiredArgsConstructor
@Tag(name = "Reservations", description = "Cycle de réservation, disponibilité, voyageurs et billets publics.")
@ApiResponses({
        @ApiResponse(responseCode = "400", description = "Données invalides ou règle métier non respectée.", content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "401", description = "Jeton absent, invalide ou expiré.", content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "403", description = "Rôle insuffisant ou réservation appartenant à un autre client.", content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "404", description = "Réservation, publication ou billet introuvable.", content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "409", description = "Conflit d’état ou places insuffisantes.", content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "503", description = "MS2 ou un service requis est indisponible.", content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
})
public class ReservationController {

    private final ReservationService reservationService;

    @PostMapping
    @Operation(summary = "Créer une réservation", description = "Vérifie MS2, les places et les voyageurs; crée une réservation avec paiement en attente.")
    @ApiResponse(responseCode = "201", description = "Réservation créée.", content = @Content(schema = @Schema(implementation = ReservationResponse.class)))
    @PreAuthorize("hasRole('TOURISTE') and @acces.estLeClient(#req.idClient())")
    public ResponseEntity<ReservationResponse> creer(@Valid @RequestBody ReservationRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(reservationService.creerReservation(req));
    }

    @GetMapping
    @Operation(summary = "Lister les réservations", description = "Liste administrative, filtrable par statut.")
    @ApiResponse(responseCode = "200", description = "Liste récupérée.", content = @Content(array = @ArraySchema(schema = @Schema(implementation = ReservationResponse.class))))
    public List<ReservationResponse> lister(@RequestParam(required = false) StatutReservation statut) {
        return reservationService.getReservations(statut);
    }

    @GetMapping("/client/{idClient}")
    @Operation(summary = "Lister les réservations d’un client")
    @ApiResponse(responseCode = "200", description = "Réservations du client récupérées.", content = @Content(array = @ArraySchema(schema = @Schema(implementation = ReservationResponse.class))))
    @PreAuthorize("@acces.clientOuAdmin(#idClient)")
    public List<ReservationResponse> parClient(@PathVariable Long idClient) {
        return reservationService.getReservationsClient(idClient);
    }

    @GetMapping("/prestataire")
    @Operation(summary = "Lister les réservations de l’agence connectée")
    @ApiResponse(responseCode = "200", description = "Réservations de l’agence récupérées.", content = @Content(array = @ArraySchema(schema = @Schema(implementation = ReservationResponse.class))))
    @PreAuthorize("hasRole('PRESTATAIRE')")
    public List<ReservationResponse> parPrestataire() {
        return reservationService.getReservationsPrestataire(KeycloakSecurity.idMetier());
    }

    @GetMapping("/disponibilite")
    @Operation(summary = "Consulter prix et disponibilité", description = "MS3 consulte le catalogue MS2 et calcule les places encore disponibles.")
    @ApiResponse(responseCode = "200", description = "Prix, capacité et places disponibles.", content = @Content(schema = @Schema(implementation = DisponibiliteResponse.class)))
    public DisponibiliteResponse disponibilite(
            @RequestParam TypeReservation typeReservation,
            @RequestParam(required = false) Long idActivite,
            @RequestParam(required = false) Long idOffre) {
        return reservationService.getDisponibilite(typeReservation, idActivite, idOffre);
    }

    @GetMapping("/billet/{jeton}")
    @Operation(summary = "Consulter un billet confirmé avec son jeton", description = "Route publique; le jeton est une clé d’accès au billet et ne doit pas être partagé.")
    @ApiResponse(responseCode = "200", description = "Billet confirmé récupéré.", content = @Content(schema = @Schema(implementation = BilletPublicResponse.class)))
    public BilletPublicResponse billetPublic(@PathVariable String jeton) {
        return reservationService.getBilletPublic(jeton);
    }

    @GetMapping("/{id}")
    @Operation(summary = "Consulter une réservation par identifiant")
    @ApiResponse(responseCode = "200", description = "Réservation récupérée.", content = @Content(schema = @Schema(implementation = ReservationResponse.class)))
    @PreAuthorize("@acces.reservationDuClientOuAdmin(#id)")
    public ReservationResponse parId(@PathVariable Long id) {
        return reservationService.getReservation(id);
    }

    @PutMapping("/{id}/participants")
    @Operation(summary = "Modifier la destination et les voyageurs d’une réservation active")
    @ApiResponse(responseCode = "200", description = "Réservation modifiée avec supplément ou remboursement simulé éventuel.", content = @Content(schema = @Schema(implementation = ReservationModificationResponse.class)))
    @PreAuthorize("@acces.reservationDuClient(#id)")
    public ReservationModificationResponse modifierParticipants(@PathVariable Long id,
                                                               @Valid @RequestBody ParticipantsRequest req) {
        return reservationService.modifierParticipants(id, req);
    }

    @PatchMapping("/{id}/cancel")
    @Operation(summary = "Annuler une réservation")
    @ApiResponse(responseCode = "200", description = "Réservation annulée.", content = @Content(schema = @Schema(implementation = ReservationResponse.class)))
    @PreAuthorize("@acces.reservationDuClient(#id)")
    public ReservationResponse annuler(@PathVariable Long id,
                                       @RequestBody(required = false) AnnulationRequest req) {
        return reservationService.annulerReservation(id, KeycloakSecurity.idMetier(), req == null ? null : req.motif());
    }

    @PatchMapping("/{id}/date-prelevement")
    @Operation(summary = "Choisir le jour du prélèvement du solde",
            description = "Entre aujourd'hui et 72 h avant l'activité. Aujourd'hui : prélèvement simulé dans la minute.")
    @ApiResponse(responseCode = "200", description = "Date du prélèvement modifiée.", content = @Content(schema = @Schema(implementation = ReservationResponse.class)))
    @PreAuthorize("@acces.reservationDuClient(#id)")
    public ReservationResponse deplacerPrelevement(@PathVariable Long id,
                                                   @Valid @RequestBody DatePrelevementRequest req) {
        return reservationService.deplacerPrelevement(id, req.date());
    }

    @DeleteMapping("/{id}")
    @Operation(summary = "Supprimer une réservation annulée ou expirée")
    @ApiResponse(responseCode = "204", description = "Réservation et paiements supprimés.")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        reservationService.supprimerReservation(id);
        return ResponseEntity.noContent().build();
    }
}
