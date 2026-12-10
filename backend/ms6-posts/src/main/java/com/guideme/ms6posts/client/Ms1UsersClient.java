package com.guideme.ms6posts.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/** Client OpenFeign vers ms1-users (découverte via Eureka ou MS1_URL). */
@FeignClient(name = "ms1-users", url = "${ms1.url:}")
public interface Ms1UsersClient {

    @GetMapping("/api/utilisateurs/{id}")
    UtilisateurDto consulterUtilisateur(@PathVariable("id") Long id);

    record UtilisateurDto(Long idUtilisateur, String nom, String prenom, String role, String statut) {}
}
