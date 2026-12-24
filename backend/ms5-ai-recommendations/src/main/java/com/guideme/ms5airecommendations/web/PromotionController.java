package com.guideme.ms5airecommendations.web;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import com.guideme.ms5airecommendations.domain.Promotion;
import com.guideme.ms5airecommendations.service.PromotionService;

import jakarta.validation.Valid;

/** Lecture pour tout compte connecte ; creation et suppression reservees a l'administrateur. */
@RestController
@RequestMapping("/api/promotions")
public class PromotionController {

    private final PromotionService service;

    public PromotionController(PromotionService service) {
        this.service = service;
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Promotion creer(@Valid @RequestBody DemandePromotion demande) {
        return service.creer(demande);
    }

    @GetMapping
    public List<Promotion> enCours() {
        return service.enCours();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void supprimer(@PathVariable Long id) {
        service.supprimer(id);
    }
}
