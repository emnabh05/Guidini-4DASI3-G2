package com.guideme.ms4missionsoffers.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.http.HttpHeaders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;

import java.util.List;

@FeignClient(name = "ms1-users", configuration = com.guideme.ms4missionsoffers.config.TransmissionJeton.class)
public interface Ms1ProfessionnelsClient {
    @GetMapping("/api/professionnels")
    List<Professionnel> rechercher(
            @RequestParam("type") String type,
            @RequestParam("langue") String langue,
            @RequestHeader(HttpHeaders.AUTHORIZATION) String autorisation);

    record Professionnel(Long idUtilisateur, String nom, String prenom, String typeProfessionnel,
                          String description, String disponibilite, String langues, Integer experienceAns) {
    }

    @GetMapping("/api/utilisateurs/me")
    com.guideme.ms4missionsoffers.config.ComptesActifsFilter.Compte moi();

    @GetMapping("/api/utilisateurs/{id}")
    Compte consulterCompte(@PathVariable("id") Long id);

    record Compte(String role, String statut) {
    }
}
