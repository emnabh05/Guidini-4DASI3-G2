package com.guideme.ms3_reservations_payments.controller;

import com.guideme.ms3_reservations_payments.dto.AnnulationRequest;
import com.guideme.ms3_reservations_payments.dto.DisponibiliteResponse;
import com.guideme.ms3_reservations_payments.dto.ParticipantsRequest;
import com.guideme.ms3_reservations_payments.dto.ReservationRequest;
import com.guideme.ms3_reservations_payments.dto.ReservationResponse;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import com.guideme.ms3_reservations_payments.service.ReservationService;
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
public class ReservationController {

    private final ReservationService reservationService;

    @PostMapping
    @PreAuthorize("hasRole('TOURISTE') and @acces.estLeClient(#req.idClient())")
    public ResponseEntity<ReservationResponse> creer(@Valid @RequestBody ReservationRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(reservationService.creerReservation(req));
    }

    @GetMapping
    public List<ReservationResponse> lister(@RequestParam(required = false) StatutReservation statut) {
        return reservationService.getReservations(statut);
    }

    @GetMapping("/client/{idClient}")
    @PreAuthorize("@acces.clientOuAdmin(#idClient)")
    public List<ReservationResponse> parClient(@PathVariable Long idClient) {
        return reservationService.getReservationsClient(idClient);
    }

    @GetMapping("/prestataire")
    @PreAuthorize("hasRole('PRESTATAIRE')")
    public List<ReservationResponse> parPrestataire() {
        return reservationService.getReservationsPrestataire(KeycloakSecurity.idMetier());
    }

    @GetMapping("/disponibilite")
    public DisponibiliteResponse disponibilite(
            @RequestParam TypeReservation typeReservation,
            @RequestParam(required = false) Long idActivite,
            @RequestParam(required = false) Long idOffre) {
        return reservationService.getDisponibilite(typeReservation, idActivite, idOffre);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@acces.reservationDuClientOuAdmin(#id)")
    public ReservationResponse parId(@PathVariable Long id) {
        return reservationService.getReservation(id);
    }

    @PutMapping("/{id}/participants")
    @PreAuthorize("@acces.reservationDuClient(#id)")
    public ReservationResponse modifierParticipants(@PathVariable Long id,
                                                    @Valid @RequestBody ParticipantsRequest req) {
        return reservationService.modifierParticipants(id, req);
    }

    @PatchMapping("/{id}/cancel")
    @PreAuthorize("@acces.reservationDuClient(#id)")
    public ReservationResponse annuler(@PathVariable Long id,
                                       @RequestBody(required = false) AnnulationRequest req) {
        return reservationService.annulerReservation(id, KeycloakSecurity.idMetier(), req == null ? null : req.motif());
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(@PathVariable Long id) {
        reservationService.supprimerReservation(id);
        return ResponseEntity.noContent().build();
    }
}
