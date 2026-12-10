package com.guidini.ms2.config;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.stereotype.Component;

/** Composant "stockageImages" de /actuator/health : MS2 doit pouvoir enregistrer les photos. */
@Component
public class StockageImagesHealthIndicator implements HealthIndicator {
    private final Path dossier;

    public StockageImagesHealthIndicator(@Value("${guidini.images.dossier:./data/images}") String dossier) {
        this.dossier = Path.of(dossier);
    }

    @Override
    public Health health() {
        try {
            Files.createDirectories(dossier);
        } catch (IOException ex) {
            return Health.down(ex).build();
        }
        return (Files.isWritable(dossier) ? Health.up() : Health.down())
                .withDetail("dossier", dossier.toString())
                .build();
    }
}
