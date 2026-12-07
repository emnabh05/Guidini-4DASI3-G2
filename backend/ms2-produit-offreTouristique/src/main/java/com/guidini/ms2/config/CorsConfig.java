package com.guidini.ms2.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Autorise l'application Angular a appeler MS2 depuis le navigateur. */
@Configuration
public class CorsConfig implements WebMvcConfigurer {
    private final String[] origines;

    public CorsConfig(@Value("${guidini.cors.origines:http://localhost:4200}") String[] origines) {
        this.origines = origines;
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins(origines)
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE")
                .allowedHeaders("*");
    }
}
