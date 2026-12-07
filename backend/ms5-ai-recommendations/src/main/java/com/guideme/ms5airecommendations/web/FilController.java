package com.guideme.ms5airecommendations.web;

import com.guideme.ms5airecommendations.domain.Recommandation;
import com.guideme.ms5airecommendations.domain.Theme;
import com.guideme.ms5airecommendations.service.FilService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Set;

@RestController
@RequestMapping("/api")
@CrossOrigin(origins = "http://localhost:4200")
public class FilController {

    private final FilService service;

    public FilController(FilService service) {
        this.service = service;
    }

    /** Liste a cocher a la creation du compte. */
    @GetMapping("/themes")
    public Theme[] themes() {
        return Theme.values();
    }

    @PutMapping("/touristes/{idTouriste}/interets")
    public ProfilInterets choisir(@PathVariable Long idTouriste, @Valid @RequestBody ChoixInterets choix) {
        return service.choisir(idTouriste, choix.interets());
    }

    @GetMapping("/touristes/{idTouriste}/interets")
    public ProfilInterets profil(@PathVariable Long idTouriste) {
        return service.profil(idTouriste);
    }

    @PostMapping("/touristes/{idTouriste}/interactions")
    @ResponseStatus(HttpStatus.CREATED)
    public Set<Theme> enregistrer(@PathVariable Long idTouriste, @Valid @RequestBody DemandeInteraction demande) {
        return service.enregistrer(idTouriste, demande);
    }

    @PostMapping("/touristes/{idTouriste}/fil")
    @ResponseStatus(HttpStatus.CREATED)
    public Recommandation fil(@PathVariable Long idTouriste,
            @RequestParam(defaultValue = "10") @Min(1) @Max(20) int limite) {
        return service.generer(idTouriste, limite);
    }

    public record ChoixInterets(@NotNull Set<@NotNull Theme> interets) {}
}
