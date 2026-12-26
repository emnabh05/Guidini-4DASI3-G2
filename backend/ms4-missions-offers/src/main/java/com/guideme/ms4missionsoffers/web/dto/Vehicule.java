package com.guideme.ms4missionsoffers.web.dto;

public record Vehicule(String marque, String modele, String type, Integer places,
                       Boolean climatisation, Integer bagages, Boolean disponible, String photo) {}
