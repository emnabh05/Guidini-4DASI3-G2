package com.guideme.ms5airecommendations.web;

import com.guideme.ms5airecommendations.domain.CentreInteret;
import com.guideme.ms5airecommendations.service.CentreInteretService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

import java.util.List;

/** CRUD des centres d'interet. GET sert aussi de liste a cocher a l'inscription. */
@RestController
@RequestMapping("/api/centres-interet")
@CrossOrigin(origins = "http://localhost:4200")
public class CentreInteretController {

    private final CentreInteretService service;

    public CentreInteretController(CentreInteretService service) {
        this.service = service;
    }

    @PostMapping
    public ResponseEntity<CentreInteret> creer(@Valid @RequestBody Creation demande) {
        CentreInteret cree = service.creer(demande.code(), demande.libelle(), demande.motsCles());
        return ResponseEntity.created(ServletUriComponentsBuilder.fromCurrentRequest()
                .path("/{id}").buildAndExpand(cree.getId()).toUri())
                .body(cree);
    }

    @GetMapping
    public List<CentreInteret> lister() {
        return service.lister();
    }

    @GetMapping("/{id}")
    public CentreInteret consulter(@PathVariable Long id) {
        return service.consulter(id);
    }

    @PutMapping("/{id}")
    public CentreInteret modifier(@PathVariable Long id, @Valid @RequestBody Modification demande) {
        return service.modifier(id, demande.libelle(), demande.motsCles());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void supprimer(@PathVariable Long id) {
        service.supprimer(id);
    }

    public record Creation(
            @NotBlank @Pattern(regexp = "[A-Z0-9_]{2,30}", message = "Majuscules, chiffres ou _ (2 à 30).") String code,
            @NotBlank @Size(max = 100) String libelle,
            @NotEmpty List<@NotBlank @Size(max = 50) String> motsCles
    ) {}

    public record Modification(
            @NotBlank @Size(max = 100) String libelle,
            @NotEmpty List<@NotBlank @Size(max = 50) String> motsCles
    ) {}
}
