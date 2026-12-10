package com.guideme.ms1users.controller;

import com.guideme.ms1users.dto.HistoriqueResponse;
import com.guideme.ms1users.service.HistoriqueService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/utilisateurs")
@RequiredArgsConstructor
public class HistoriqueController {

    private final HistoriqueService service;

    @GetMapping("/{id}/historique")
    public HistoriqueResponse historique(@PathVariable Long id) {
        return service.getHistorique(id);
    }
}