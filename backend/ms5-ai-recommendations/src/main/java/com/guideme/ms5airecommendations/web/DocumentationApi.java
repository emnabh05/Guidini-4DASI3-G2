package com.guideme.ms5airecommendations.web;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import io.swagger.v3.oas.annotations.servers.Server;
import org.springframework.context.annotation.Configuration;

/** Ajoute le bouton "Authorize" a Swagger pour joindre un token JWT de MS1 (facultatif). */
@Configuration
/** Serveur "/" : Swagger appelle l'adresse d'ou la page est ouverte (Gateway ou MS5), pas l'IP choisie par Eureka. */
@OpenAPIDefinition(security = @SecurityRequirement(name = "jwt"), servers = @Server(url = "/"))
@SecurityScheme(name = "jwt", type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
public class DocumentationApi {
}
