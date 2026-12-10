package com.guideme.ms5airecommendations.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.List;

/** MS2 : ne renvoie que les produits publies. */
@FeignClient(name = "ms2-produit-offre-touristique", url = "${services.ms2.url:}")
public interface ProduitClient {

    @GetMapping("/api/produits")
    List<ProduitDto> produitsPublies();

    @GetMapping("/api/produits/{id}")
    ProduitDto produit(@PathVariable("id") Long id);

    @GetMapping("/api/offresTouristiques/{id}")
    OffreDto offre(@PathVariable("id") Long id);
}
