package com.guideme.ms1users.controller;

import com.guideme.ms1users.dto.DocumentRequest;
import com.guideme.ms1users.dto.DocumentResponse;
import com.guideme.ms1users.dto.FichierResponse;
import com.guideme.ms1users.service.DocumentProfessionnelService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.util.List;

@RestController
@RequestMapping("/api/documents")
@RequiredArgsConstructor
public class DocumentController {

    private final DocumentProfessionnelService service;

    @PreAuthorize("@acces.proprietaireOuAdmin(#req.idUtilisateur())")
    @PostMapping
    public ResponseEntity<DocumentResponse> deposer(@Valid @RequestBody DocumentRequest req) {
        return ResponseEntity.status(HttpStatus.CREATED).body(service.deposer(req));
    }

    @PreAuthorize("@acces.proprietaireOuAdmin(#idUtilisateur)")
    @GetMapping("/mes-documents")
    public List<DocumentResponse> mesDocuments(@RequestParam Long idUtilisateur) {
        return service.mesDocuments(idUtilisateur);
    }

    /** Fichier d'un document : reserve a son proprietaire et a l'administrateur (verifie par le service). */
    @GetMapping("/{id}/fichier")
    public ResponseEntity<byte[]> fichier(@PathVariable Long id) {
        FichierResponse f = service.fichier(id);
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType(f.type()))
                .cacheControl(CacheControl.noStore())
                .header("X-Content-Type-Options", "nosniff")
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        ContentDisposition.attachment().filename(f.nom(), StandardCharsets.UTF_8).build().toString())
                .body(f.contenu());
    }
}