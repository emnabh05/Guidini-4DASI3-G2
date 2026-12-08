package com.guideme.ms5airecommendations.web;

import java.util.Map;
import java.util.Set;

public record ProfilInterets(Set<String> interetsChoisis, Map<String, Double> scores) {}
