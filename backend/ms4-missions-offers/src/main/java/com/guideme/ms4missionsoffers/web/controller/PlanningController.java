package com.guideme.ms4missionsoffers.web.controller;

import com.guideme.ms4missionsoffers.service.PlanningService;
import com.guideme.ms4missionsoffers.service.PlanningService.Periode;
import com.guideme.ms4missionsoffers.web.AccesMs4;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/missions/planning")
public class PlanningController {
    private final PlanningService planning;
    private final AccesMs4 acces;

    public PlanningController(PlanningService planning, AccesMs4 acces) {
        this.planning = planning;
        this.acces = acces;
    }

    private long professionnel() {
        var moi = acces.identite();
        AccesMs4.exiger(moi.professionnel());
        return moi.id();
    }

    @GetMapping
    public List<Periode> absences() { return planning.absences(professionnel()); }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public void ajouter(@RequestBody Periode periode) { planning.ajouter(professionnel(), periode); }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void retirer(@PathVariable long id) { planning.retirer(professionnel(), id); }

    @GetMapping("/occupes")
    public Set<Long> occupes(@RequestParam LocalDate debut, @RequestParam LocalDate fin) {
        AccesMs4.exiger(acces.identite().agence());
        return planning.occupes(debut, fin);
    }
}
