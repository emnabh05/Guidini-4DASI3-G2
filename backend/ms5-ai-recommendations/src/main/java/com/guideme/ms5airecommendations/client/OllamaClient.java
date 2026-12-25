package com.guideme.ms5airecommendations.client;

import java.time.Duration;
import java.util.List;
import java.util.Map;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** Appel du modele de langage execute en local par Ollama : les messages ne quittent pas la machine. */
@Component
public class OllamaClient {

    private final RestClient http;
    private final String modele;

    public OllamaClient(@Value("${ms5.ia.url}") String url,
                        @Value("${ms5.ia.modele}") String modele,
                        @Value("${ms5.ia.delai}") Duration delai) {
        SimpleClientHttpRequestFactory requetes = new SimpleClientHttpRequestFactory();
        requetes.setConnectTimeout(Duration.ofSeconds(2));
        requetes.setReadTimeout(delai);
        this.http = RestClient.builder().baseUrl(url).requestFactory(requetes).build();
        this.modele = modele;
    }

    /** Renvoie le texte produit par le modele, contraint au schema JSON fourni. */
    public String discuter(String consigne, String message, Map<String, Object> schema) {
        Reponse reponse = http.post().uri("/api/chat")
                .contentType(MediaType.APPLICATION_JSON)
                .body(Map.of(
                        "model", modele,
                        "stream", false,
                        "format", schema,
                        "options", Map.of("temperature", 0.2),
                        "messages", List.of(
                                Map.of("role", "system", "content", consigne),
                                Map.of("role", "user", "content", message))))
                .retrieve()
                .body(Reponse.class);
        if (reponse == null || reponse.message() == null || reponse.message().content() == null) {
            throw new IllegalStateException("Reponse vide d'Ollama");
        }
        return reponse.message().content();
    }

    record Reponse(Message message) {}

    record Message(String content) {}
}
