package com.guidini.ms2.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.parameters.HeaderParameter;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import org.springdoc.core.customizers.OperationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

/**
 * Documentation Swagger de MS2, utilisable de deux facons :
 * - via la Gateway (serveur 8080) : bouton Authorize avec le JWT de MS1, la Gateway en deduit l'identite ;
 * - en direct (serveur 8082) : renseigner X-User-Id et X-User-Role, que la Gateway ajoute normalement.
 */
@Configuration
public class OpenApiConfig {

    private static final String JWT = "jwt";

    @Bean
    public OpenAPI ms2OpenApi() {
        return new OpenAPI()
                .info(new Info().title("MS2 - Produits et offres touristiques").version("1.0")
                        .description("Catalogue Guidini : produits, etapes, offres, images et circuit de validation. "
                                + "Via la Gateway : Authorize avec le jeton de /api/auth/connexion. "
                                + "En direct sur 8082 : remplir X-User-Id et X-User-Role."))
                .servers(List.of(
                        new Server().url("http://localhost:8080").description("Via l'API Gateway (JWT)"),
                        new Server().url("http://localhost:8082").description("MS2 en direct (en-tetes X-User-*)")))
                .components(new Components().addSecuritySchemes(JWT, new SecurityScheme()
                        .type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")
                        .description("Jeton renvoye par MS1 a la connexion (sans le prefixe Bearer).")))
                .addSecurityItem(new SecurityRequirement().addList(JWT));
    }

    /** Ajoute a chaque operation les en-tetes d'identite, facultatifs, pour tester MS2 sans la Gateway. */
    @Bean
    public OperationCustomizer entetesIdentite() {
        return (operation, handlerMethod) -> operation
                .addParametersItem(new HeaderParameter().name("X-User-Id").required(false)
                        .description("En direct uniquement : id MS1 de l'utilisateur (ex. 2)")
                        .schema(new StringSchema()))
                .addParametersItem(new HeaderParameter().name("X-User-Role").required(false)
                        .description("En direct uniquement : ADMIN, PRESTATAIRE ou TOURISTE")
                        .schema(new StringSchema()._enum(List.of("ADMIN", "PRESTATAIRE", "TOURISTE"))));
    }
}
