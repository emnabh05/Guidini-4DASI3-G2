package com.guidini.ms2.config;

import io.swagger.v3.oas.models.Components;
import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.Operation;
import io.swagger.v3.oas.models.PathItem.HttpMethod;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.Content;
import io.swagger.v3.oas.models.media.IntegerSchema;
import io.swagger.v3.oas.models.media.MediaType;
import io.swagger.v3.oas.models.media.ObjectSchema;
import io.swagger.v3.oas.models.media.Schema;
import io.swagger.v3.oas.models.media.StringSchema;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.responses.ApiResponses;
import io.swagger.v3.oas.models.security.SecurityRequirement;
import io.swagger.v3.oas.models.security.SecurityScheme;
import io.swagger.v3.oas.models.servers.Server;
import org.springdoc.core.customizers.OpenApiCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.List;

/**
 * Documentation Swagger de MS2, ouverte via la Gateway (8080) ou en direct (8082). Dans les deux cas, l'identite
 * vient du jeton Keycloak (bouton Authorize) : la Gateway et MS2 le verifient chacun de leur cote.
 * Les codes de retour sont ajoutes ici pour toutes les routes, au lieu d'etre repetes sur chaque methode.
 */
@Configuration
public class OpenApiConfig {

    private static final String JWT = "keycloak";
    private static final String ERREUR = "Erreur";

    @Bean
    public OpenAPI ms2OpenApi() {
        return new OpenAPI()
                .info(new Info().title("MS2 - Produits et offres touristiques").version("1.0")
                        .description("Catalogue Guidini : produits, etapes, offres, images et circuit de validation. "
                                + "La lecture du catalogue est publique. Pour le reste : bouton Authorize avec "
                                + "l'access token Keycloak (realm Guidini) d'un prestataire ou d'un administrateur."))
                .servers(List.of(
                        new Server().url("http://localhost:8080").description("Via l'API Gateway"),
                        new Server().url("http://localhost:8082").description("MS2 en direct")))
                .components(new Components().addSecuritySchemes(JWT, new SecurityScheme()
                                .type(SecurityScheme.Type.HTTP).scheme("bearer").bearerFormat("JWT")
                                .description("Access token delivre par Keycloak (sans le prefixe Bearer).")));
    }

    /** Codes de retour de chaque operation, d'apres les regles de SecurityConfig, des services et des controleurs. */
    @Bean
    public OpenApiCustomizer codesDeRetour() {
        Schema<?> erreur = new ObjectSchema().description("Erreur au format application/problem+json")
                .addProperty("status", new IntegerSchema().description("Code HTTP").example(404))
                .addProperty("detail", new StringSchema().description("Explication").example("Publication introuvable : 12"));
        return api -> {
            // Ajoute ici : springdoc retire avant cette etape les schemas qu'aucune route n'utilise encore.
            api.getComponents().addSchemas(ERREUR, erreur);
            api.getPaths().forEach((chemin, item) -> item.readOperationsMap()
                    .forEach((methode, operation) -> documenter(chemin, methode, operation)));
        };
    }

    private static void documenter(String chemin, HttpMethod methode, Operation operation) {
        boolean ecriture = methode != HttpMethod.GET;
        boolean gestion = ecriture || chemin.endsWith("/gestion") || chemin.endsWith("/mes-publications")
                || chemin.endsWith("/demandes-publication");
        boolean etapeSeule = chemin.equals("/api/etapes/{idEtape}");
        boolean creation = methode == HttpMethod.POST && (chemin.equals("/api/produits")
                || chemin.equals("/api/offresTouristiques") || chemin.endsWith("/etapes") || chemin.endsWith("/dupliquer"));
        boolean suppression = methode == HttpMethod.DELETE && !chemin.contains("/produits/{idProduit}");
        ApiResponses reponses = operation.getResponses();

        if (creation) succes(reponses, "201", "Cree : l'en-tete Location donne son adresse.");
        else if (suppression) succes(reponses, "204", "Supprime, sans contenu.");
        else if (reponses.get("200") != null) reponses.get("200").setDescription("Succes.");
        else if (reponses.get("201") != null) reponses.get("201").setDescription("Cree.");

        if (operation.getParameters() != null || operation.getRequestBody() != null) {
            erreur(reponses, "400", "Donnees invalides : champ manquant, valeur incoherente ou mauvais format.");
        }
        if (gestion || etapeSeule) {
            erreur(reponses, "401", "Jeton absent, invalide ou expire"
                    + (gestion ? "." : " (si le circuit n'est pas publie)."));
            erreur(reponses, "403", gestion ? "Role insuffisant, ressource d'un autre prestataire ou compte non actif."
                    : "Circuit non publie d'un autre prestataire.");
            operation.addSecurityItem(new SecurityRequirement().addList(JWT)); // cadenas : catalogue public exclu
        }
        boolean offreCreee = methode == HttpMethod.POST && chemin.equals("/api/offresTouristiques");
        if (chemin.contains("{id") || chemin.equals("/api/produits/meteo") || offreCreee) {
            erreur(reponses, "404", offreCreee ? "Un produit de l'offre est introuvable."
                    : gestion ? "Ressource introuvable." : "Ressource introuvable ou non publiee.");
        }
        if (ecriture) {
            boolean sansConflit = creation && !chemin.endsWith("/etapes") || chemin.equals("/api/images")
                    || chemin.endsWith("/archiver") || chemin.endsWith("/date");
            if (!sansConflit) erreur(reponses, "409", "Action impossible dans le statut actuel.");
            erreur(reponses, "503", "MS1 indisponible : le compte ne peut pas etre verifie.");
        }
    }

    /** Remplace le 200 suppose par springdoc par le vrai code de succes, en gardant le schema de la reponse. */
    private static void succes(ApiResponses reponses, String code, String description) {
        ApiResponse reponse = reponses.remove("200");
        if (reponse == null) reponse = new ApiResponse();
        if (code.equals("204")) reponse.setContent(null);
        reponses.addApiResponse(code, reponse.description(description));
    }

    private static void erreur(ApiResponses reponses, String code, String description) {
        reponses.addApiResponse(code, new ApiResponse().description(description).content(new Content()
                .addMediaType("application/problem+json", new MediaType()
                        .schema(new Schema<>().$ref("#/components/schemas/" + ERREUR)))));
    }
}
