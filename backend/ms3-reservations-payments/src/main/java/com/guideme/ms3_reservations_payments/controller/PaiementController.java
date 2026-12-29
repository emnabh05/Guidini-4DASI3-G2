package com.guideme.ms3_reservations_payments.controller;

import com.guideme.ms3_reservations_payments.dto.PaiementRequest;
import com.guideme.ms3_reservations_payments.dto.PaiementResponse;
import com.guideme.ms3_reservations_payments.dto.PaiementImpactResponse;
import com.guideme.ms3_reservations_payments.service.PaiementService;
import com.guideme.ms3_reservations_payments.config.KeycloakSecurity;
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
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/paiements")
@RequiredArgsConstructor
@Tag(name = "Paiements", description = "Paiements simulés, règlement en espèces et impact solidaire.")
@ApiResponses({
        @ApiResponse(responseCode = "400", description = "Données de paiement invalides.", content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "401", description = "Jeton absent, invalide ou expiré.", content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "403", description = "Rôle insuffisant ou paiement appartenant à un autre client.", content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "404", description = "Paiement ou réservation introuvable.", content = @Content(schema = @Schema(implementation = ErrorResponse.class))),
        @ApiResponse(responseCode = "409", description = "Paiement incompatible avec l’état de la réservation.", content = @Content(schema = @Schema(implementation = ErrorResponse.class)))
})
public class PaiementController {

    private final PaiementService paiementService;

    @GetMapping("/impact")
    @Operation(summary = "Consulter l’impact solidaire")
    @ApiResponse(responseCode = "200", description = "Total des dons et nombre de voyageurs solidaires.", content = @Content(schema = @Schema(implementation = PaiementImpactResponse.class)))
    @PreAuthorize("hasRole('TOURISTE')")
    public PaiementImpactResponse impact() {
        return paiementService.getImpact();
    }

    @PostMapping
    @Operation(summary = "Payer une réservation", description = "Simulation carte/PayPal ou réservation à régler en espèces; prend en charge l’acompte et le don solidaire de 1 dinar.")
    @ApiResponse(responseCode = "201", description = "Paiement traité.", content = @Content(schema = @Schema(implementation = PaiementResponse.class)))
    @PreAuthorize("hasRole('TOURISTE') and @acces.reservationDuClient(#req.idReservation())")
    public ResponseEntity<PaiementResponse> payer(@Valid @RequestBody PaiementRequest req,
                                                   @RequestHeader(name = "Idempotency-Key", required = false) String cle) {
        return ResponseEntity.status(HttpStatus.CREATED).body(paiementService.effectuerPaiement(req, cle));
    }

    @GetMapping("/{id}")
    @Operation(summary = "Consulter un paiement")
    @ApiResponse(responseCode = "200", description = "Paiement récupéré.", content = @Content(schema = @Schema(implementation = PaiementResponse.class)))
    @PreAuthorize("@acces.paiementDuClientOuAdmin(#id)")
    public PaiementResponse parId(@PathVariable Long id) {
        return paiementService.getPaiement(id);
    }

    @GetMapping("/reservation/{idReservation}")
    @Operation(summary = "Lister les paiements d’une réservation")
    @ApiResponse(responseCode = "200", description = "Paiements récupérés.", content = @Content(array = @ArraySchema(schema = @Schema(implementation = PaiementResponse.class))))
    @PreAuthorize("@acces.reservationDuClientOuAdmin(#idReservation)")
    public List<PaiementResponse> parReservation(@PathVariable Long idReservation) {
        return paiementService.getPaiementsReservation(idReservation);
    }

    @PatchMapping("/{id}/regler")
    @Operation(summary = "Confirmer le règlement en espèces", description = "Action prestataire propriétaire ou administrateur.")
    @ApiResponse(responseCode = "200", description = "Règlement confirmé.", content = @Content(schema = @Schema(implementation = PaiementResponse.class)))
    @PreAuthorize("hasAnyRole('PRESTATAIRE','ADMIN')")
    public PaiementResponse reglerEspeces(@PathVariable Long id) {
        return paiementService.reglerEspeces(id, KeycloakSecurity.idMetier(), KeycloakSecurity.aRole("ADMIN"));
    }
}
