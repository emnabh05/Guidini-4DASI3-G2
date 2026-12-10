package com.guideme.ms3_reservations_payments.client;

import com.guideme.ms3_reservations_payments.client.dto.OffreCatalogueResponse;
import com.guideme.ms3_reservations_payments.client.dto.ProduitCatalogueResponse;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/** Appels synchrones vers les publications du catalogue MS2. */
@FeignClient(name = "ms2-produit-offre-touristique")
public interface Ms2CatalogueClient {

    @GetMapping("/api/produits/{id}")
    ProduitCatalogueResponse getProduitPublie(@PathVariable("id") Long id);

    @GetMapping("/api/offresTouristiques/{id}")
    OffreCatalogueResponse getOffrePubliee(@PathVariable("id") Long id);
}
