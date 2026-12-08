package com.guideme.ms4missionsoffers.web.controller;

import com.guideme.ms4missionsoffers.client.Ms1ProfessionnelsClient;
import com.guideme.ms4missionsoffers.client.Ms1ProfessionnelsClient.Professionnel;
import feign.FeignException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@RestController
public class ProfessionnelController {
    private final Ms1ProfessionnelsClient client;

    public ProfessionnelController(Ms1ProfessionnelsClient client) {
        this.client = client;
    }

    @GetMapping("/api/professionnels")
    public List<Professionnel> rechercher(@RequestParam(required = false) String type,
                                         @RequestParam(required = false) String langue,
                                         @RequestHeader(name = HttpHeaders.AUTHORIZATION, required = false)
                                         String autorisation) {
        try {
            return client.rechercher(type, langue, autorisation);
        } catch (FeignException erreur) {
            throw switch (erreur.status()) {
                case 400 -> new ResponseStatusException(HttpStatus.BAD_REQUEST, "Filtres de recherche invalides.");
                case 401 -> new ResponseStatusException(HttpStatus.UNAUTHORIZED);
                case 403 -> new ResponseStatusException(HttpStatus.FORBIDDEN);
                case -1, 503 -> new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                        "Le service des profils est indisponible.");
                default -> new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                        "Le service des profils n’a pas pu répondre à la recherche.");
            };
        }
    }
}
