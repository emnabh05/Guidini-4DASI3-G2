package com.guideme.ms1users.controller;

import com.guideme.ms1users.dto.HistoriqueAdminResponse;
import com.guideme.ms1users.service.HistoriqueAdminService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/admin/historique")
@RequiredArgsConstructor
public class AdminHistoriqueController {

    private final HistoriqueAdminService service;

    @GetMapping
    public HistoriqueAdminResponse historique() {
        return service.getHistoriqueGlobal();
    }
}