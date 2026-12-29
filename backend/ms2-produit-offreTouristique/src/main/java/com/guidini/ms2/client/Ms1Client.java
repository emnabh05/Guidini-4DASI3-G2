package com.guidini.ms2.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/** Appel synchrone vers MS1, trouve par son nom dans Eureka (aucune adresse en dur). */
@FeignClient(name = "ms1-users", configuration = com.guidini.ms2.config.TransmissionJeton.class)
public interface Ms1Client {

    /** Compte de l'utilisateur connecte (d'apres le jeton transmis). */
    @GetMapping("/api/utilisateurs/me")
    UtilisateurMs1 moi();

    @GetMapping("/api/utilisateurs/{id}")
    UtilisateurMs1 utilisateur(@PathVariable("id") Long id);

    @GetMapping("/api/utilisateurs/{id}/prestataire")
    PrestataireMs1 prestataire(@PathVariable("id") Long id);
}
