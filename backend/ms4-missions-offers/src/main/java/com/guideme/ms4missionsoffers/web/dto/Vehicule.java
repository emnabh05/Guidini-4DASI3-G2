package com.guideme.ms4missionsoffers.web.dto;

public record Vehicule(Long id, String marque, String modele, String type, Integer places,
                       Boolean climatisation, Integer bagages, Boolean disponible, String photo) {}
