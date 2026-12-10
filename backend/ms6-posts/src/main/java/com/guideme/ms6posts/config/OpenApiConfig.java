package com.guideme.ms6posts.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class OpenApiConfig {

    @Bean
    public OpenAPI openAPI() {
        String bearer = "bearerAuth";
        String userIdHeader = "X-User-Id";
        return new OpenAPI()
                .info(new Info()
                        .title("MS6 - Publications & Commentaires")
                        .description("API de l'espace communautaire Guidini (publications, commentaires et réponses).")
                        .version("v1"))
                // Serveur relatif "/" : Swagger appelle la Gateway (8080) ou MS6 (8086) selon la page ouverte.
                .addServersItem(new Server().url("/"))
                .addSecurityItem(new SecurityRequirement().addList(bearer))
                .components(new Components()
                        .addSecuritySchemes(bearer, new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP)
                                .scheme("bearer")
                                .bearerFormat("JWT"))
                        .addSecuritySchemes(userIdHeader, new SecurityScheme()
                                .type(SecurityScheme.Type.APIKEY)
                                .in(SecurityScheme.In.HEADER)
                                .name("X-User-Id")));
    }
}
