package com.guideme.ms1users.controller;

import com.guideme.ms1users.dto.PhotoRequest;
import com.guideme.ms1users.dto.PhotoResponse;
import com.guideme.ms1users.service.PhotoProfilService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/utilisateurs/{id}/photo")
@RequiredArgsConstructor
public class PhotoProfilController {

    private final PhotoProfilService service;

    @PreAuthorize("@acces.proprietaireOuAdmin(#id)")
    @GetMapping
    public PhotoResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PreAuthorize("@acces.proprietaireOuAdmin(#id)")
    @PutMapping
    public PhotoResponse definir(@PathVariable Long id, @RequestBody PhotoRequest req) {
        return service.definir(id, req.photo());
    }

    @PreAuthorize("@acces.proprietaireOuAdmin(#id)")
    @DeleteMapping
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void supprimer(@PathVariable Long id) {
        service.supprimer(id);
    }
}