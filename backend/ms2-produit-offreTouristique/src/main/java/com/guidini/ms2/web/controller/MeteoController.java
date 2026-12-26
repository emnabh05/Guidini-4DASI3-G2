package com.guidini.ms2.web.controller;

import com.guidini.ms2.meteo.CarteMeteo;
import com.guidini.ms2.meteo.MeteoLieu;
import com.guidini.ms2.meteo.MeteoService;
import com.guidini.ms2.service.CataloguePublicService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/** Météo publique des produits publiés. Séparé de ProduitController : aucune transaction pendant l'appel externe. */
@RestController
@Tag(name = "Météo", description = "Météo des destinations (Open-Meteo)")
@RequestMapping("/api/produits")
public class MeteoController {
    private final CataloguePublicService catalogue;
    private final MeteoService service;

    public MeteoController(CataloguePublicService catalogue, MeteoService service) {
        this.catalogue = catalogue;
        this.service = service;
    }

    @GetMapping("/meteo")
    @Operation(summary = "Météo actuelle de chaque destination du catalogue")
    public List<MeteoLieu> destinations() {
        return service.meteo(catalogue.destinationsMeteo()).stream().map(MeteoLieu::resume).toList();
    }

    @GetMapping(path = "/meteo", params = "idProduit")
    @Operation(summary = "Météo et prévisions sur 16 jours pour les lieux d'un produit")
    public List<MeteoLieu> produit(@RequestParam Long idProduit) {
        List<MeteoLieu> lieux = service.meteo(catalogue.lieuxMeteo(idProduit));
        return lieux.isEmpty() ? service.meteo(catalogue.gouvernoratMeteo(idProduit)) : lieux;
    }

    @GetMapping("/meteo-carte")
    @Operation(summary = "Grille météo de la Tunisie, heure par heure, pour colorer la carte")
    public CarteMeteo carte() {
        return service.carte();
    }
}
