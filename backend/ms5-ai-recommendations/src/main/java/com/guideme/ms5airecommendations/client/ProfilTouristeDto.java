package com.guideme.ms5airecommendations.client;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

@JsonIgnoreProperties(ignoreUnknown = true)
public record ProfilTouristeDto(String preferences, String langue) {}
