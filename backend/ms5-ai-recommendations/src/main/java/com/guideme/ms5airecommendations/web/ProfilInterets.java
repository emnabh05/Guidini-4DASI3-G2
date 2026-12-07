package com.guideme.ms5airecommendations.web;

import com.guideme.ms5airecommendations.domain.Theme;

import java.util.Map;
import java.util.Set;

public record ProfilInterets(Set<Theme> interetsChoisis, Map<Theme, Double> scores) {}
