package com.guideme.ms5airecommendations.web;

import org.springframework.security.access.prepost.PreAuthorize;
import com.guideme.ms5airecommendations.domain.Recommandation;
import com.guideme.ms5airecommendations.service.RecommandationService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.util.List;

// L'identifiant du touriste vient de la requete tant que l'authentification n'est pas en place.
@RestController
@RequestMapping("/api/recommandations")
public class RecommandationController {

    private final RecommandationService service;

    public RecommandationController(RecommandationService service) {
        this.service = service;
    }

    @PostMapping
    @PreAuthorize("@acces.touristeOuAdmin(#demande.idTouriste())")
    public ResponseEntity<Recommandation> generer(@Valid @RequestBody DemandeRecommandation demande) {
        Recommandation creee = service.generer(demande);
        return ResponseEntity.created(ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(creee.getId()).toUri())
                .body(creee);
    }

    @GetMapping
    @PreAuthorize("@acces.touristeOuAdmin(#idTouriste)")
    public List<Recommandation> historique(@RequestParam Long idTouriste) {
        return service.historique(idTouriste);
    }

    @GetMapping("/{id}")
    @PreAuthorize("@acces.recommandationDuTouristeOuAdmin(#id)")
    public Recommandation consulter(@PathVariable Long id) {
        return service.consulter(id);
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("@acces.recommandationDuTouristeOuAdmin(#id)")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void supprimer(@PathVariable Long id) {
        service.supprimer(id);
    }
}
