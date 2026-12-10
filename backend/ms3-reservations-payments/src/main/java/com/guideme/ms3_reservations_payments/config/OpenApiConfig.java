package com.guideme.ms3_reservations_payments.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

/** Swagger utilisable via la Gateway (8080, par defaut, bouton Authorize avec le JWT de MS1) ou en direct (8083). */
@Configuration
public class OpenApiConfig {

    private static final String JWT = "jwt";

    @Bean
    public OpenAPI ms3OpenApi() {
        return new OpenAPI()
                .info(new Info().title("MS3 - Reservations et paiements").version("v1"))
                .servers(List.of(
                        new Server().url("http://localhost:8080").description("Via l'API Gateway (JWT)"),
                        new Server().url("http://localhost:8083").description("MS3 en direct")))
                .components(new Components().addSecuritySchemes(JWT, new SecurityScheme()
                        .type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")))
                .addSecurityItem(new SecurityRequirement().addList(JWT));
    }
}
