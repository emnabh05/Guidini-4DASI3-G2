package com.guideme.ms1users.controller;

import com.guideme.ms1users.dto.StatutRequest;
import com.guideme.ms1users.dto.UtilisateurResponse;
import com.guideme.ms1users.service.UtilisateurService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/admin/utilisateurs")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class AdminUtilisateurController {

    private final UtilisateurService service;

    /** Suspension, desactivation ou reactivation : ACTIF, SUSPENDU ou DESACTIVE. Keycloak est synchronise. */
    @PatchMapping("/{id}/statut")
    public UtilisateurResponse changerStatut(@PathVariable Long id, @Valid @RequestBody StatutRequest req) {
        return service.changerStatut(id, req.statut());
    }
}
