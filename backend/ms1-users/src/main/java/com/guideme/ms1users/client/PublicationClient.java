package com.guideme.ms1users.client;

import com.guideme.ms1users.config.TransmissionJeton;
import com.guideme.ms1users.dto.PublicationDto;
import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;

import java.util.List;

/** Produits et offres de MS2, tous statuts confondus (routes reservees a l'administrateur, dont le jeton est relaye). */
@FeignClient(name = "ms2-produit-offre-touristique", configuration = TransmissionJeton.class)
public interface PublicationClient {

    @GetMapping("/api/produits/gestion")
    List<PublicationDto> produits();

    @GetMapping("/api/offresTouristiques/gestion")
    List<PublicationDto> offres();
}
