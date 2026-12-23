package com.guideme.ms6posts.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/** Client OpenFeign vers ms1-users (découverte via Eureka ou MS1_URL). */
@FeignClient(name = "ms1-users", url = "${ms1.url:}", configuration = com.guideme.ms6posts.config.TransmissionJeton.class)
public interface Ms1UsersClient {

    @GetMapping("/api/utilisateurs/me")
    com.guideme.ms6posts.config.ComptesActifsFilter.Compte moi();

    @GetMapping("/api/utilisateurs/{id}")
    UtilisateurDto consulterUtilisateur(@PathVariable("id") Long id);

    record UtilisateurDto(Long idUtilisateur, String nom, String prenom, String role, String statut) {}
}
