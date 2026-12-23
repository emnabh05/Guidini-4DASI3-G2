package com.guideme.ms1users.controller;

import com.guideme.ms1users.dto.PrestataireRequest;
import com.guideme.ms1users.dto.PrestataireResponse;
import com.guideme.ms1users.service.PrestataireService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/utilisateurs/{idUtilisateur}/prestataire")
@RequiredArgsConstructor
public class PrestataireController {

    private final PrestataireService service;

    @PreAuthorize("@acces.proprietaireOuAdmin(#idUtilisateur)")
    @PostMapping
    public ResponseEntity<PrestataireResponse> create(@PathVariable Long idUtilisateur,
                                                      @Valid @RequestBody PrestataireRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.create(idUtilisateur, req));
    }

    @GetMapping
    public PrestataireResponse get(@PathVariable Long idUtilisateur) {
        return service.get(idUtilisateur);
    }

    @PreAuthorize("@acces.proprietaireOuAdmin(#idUtilisateur)")
    @PutMapping
    public PrestataireResponse update(@PathVariable Long idUtilisateur,
                                      @Valid @RequestBody PrestataireRequest req) {
        return service.update(idUtilisateur, req);
    }

    @PreAuthorize("@acces.proprietaireOuAdmin(#idUtilisateur)")
    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long idUtilisateur) {
        service.delete(idUtilisateur);
    }
}