package com.guideme.ms5airecommendations.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/** MS1 : preferences et langue du touriste. */
@FeignClient(name = "ms1-users", url = "${services.ms1.url:}", configuration = TransmissionJeton.class)
public interface ProfilTouristeClient {

    @GetMapping("/api/utilisateurs/me")
    com.guideme.ms5airecommendations.config.ComptesActifsFilter.Compte moi();

    @GetMapping("/api/utilisateurs/{idUtilisateur}/profil-touriste")
    ProfilTouristeDto profil(@PathVariable("idUtilisateur") Long idUtilisateur);
}
