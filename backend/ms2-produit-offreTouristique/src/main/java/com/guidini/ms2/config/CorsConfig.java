package com.guidini.ms2.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import java.nio.file.Path;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Autorise Angular (4200) et le portail Swagger de la Gateway (8080) a appeler MS2, et sert les photos envoyees. */
@Configuration
public class CorsConfig implements WebMvcConfigurer {
    private final String[] origines;

    public CorsConfig(@Value("${guidini.cors.origines:http://localhost:4200,http://localhost:8080,http://127.0.0.1:8080}") String[] origines) {
        this.origines = origines;
    }

    @Value("${guidini.images.dossier:./data/images}")
    private String dossierImages;

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        String dossier = Path.of(dossierImages).toAbsolutePath().toUri().toString();
        registry.addResourceHandler("/images/**")
                .addResourceLocations(dossier.endsWith("/") ? dossier : dossier + "/");
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(origines)
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
                .allowedHeaders("*");
    }
}
