package com.guideme.ms6posts.service;

import com.guideme.ms6posts.entity.Post;
import com.guideme.ms6posts.exception.ResourceNotFoundException;
import com.guideme.ms6posts.repository.PostRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.List;
import java.util.Map;

@Service
public class TraductionService {

    private static final Map<String, String> LANGUES = Map.of(
            "en", "English",
            "fr", "French",
            "ar", "Arabic",
            "zh", "Simplified Chinese"
    );

    public record TraductionResult(String titre, String contenu, String langue) {}

    private final PostRepository postRepository;
    private final JsonMapper mapper;
    private final String apiKey;
    private final String model;
    private final String apiUrl;
    private final HttpClient httpClient;

    public TraductionService(
            PostRepository postRepository,
            JsonMapper mapper,
            @Value("${ms6.groq.api-key:}") String apiKey,
            @Value("${ms6.groq.model:openai/gpt-oss-20b}") String model,
            @Value("${ms6.groq.url:https://api.groq.com/openai/v1/chat/completions}") String apiUrl) {
        this.postRepository = postRepository;
        this.mapper = mapper;
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.model = model;
        this.apiUrl = apiUrl;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public TraductionResult traduirePost(Long idPost, String codeLangue) {
        if (apiKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Service de traduction non configuré (clé GROQ_API_KEY manquante).");
        }
        String code = codeLangue == null ? "" : codeLangue.trim().toLowerCase();
        String nomLangue = LANGUES.get(code);
        if (nomLangue == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Langue non supportée. Choisissez : en, fr, ar ou zh.");
        }

        Post post = postRepository.findById(idPost)
                .orElseThrow(() -> new ResourceNotFoundException("Post " + idPost + " introuvable"));

        try {
            String entree = mapper.writeValueAsString(Map.of(
                    "titre", post.getTitre() != null ? post.getTitre() : "",
                    "contenu", post.getContenu() != null ? post.getContenu() : ""
            ));

            String payload = mapper.writeValueAsString(Map.of(
                    "model", model,
                    "temperature", 0.2,
                    "response_format", Map.of("type", "json_object"),
                    "messages", List.of(
                            Map.of("role", "system",
                                    "content", "You are a professional translator. Translate the JSON fields 'titre' and 'contenu' into "
                                            + nomLangue
                                            + ". Preserve line breaks and tone. Return ONLY valid JSON with exact keys 'titre' and 'contenu'."),
                            Map.of("role", "user", "content", entree)
                    )
            ));

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(apiUrl))
                    .timeout(Duration.ofSeconds(30))
                    .header("Authorization", "Bearer " + apiKey)
                    .header("Content-Type", "application/json")
                    .POST(HttpRequest.BodyPublishers.ofString(payload, StandardCharsets.UTF_8))
                    .build();

            HttpResponse<String> response = httpClient.send(
                    request, HttpResponse.BodyHandlers.ofString(StandardCharsets.UTF_8));

            if (response.statusCode() < 200 || response.statusCode() >= 300) {
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                        "Erreur du service de traduction IA (HTTP " + response.statusCode() + ").");
            }

            JsonNode root = mapper.readTree(response.body());
            String content = root.path("choices").path(0).path("message").path("content").asString("");
            JsonNode traduit = mapper.readTree(content);
            String titre = traduit.path("titre").asString(post.getTitre());
            String contenu = traduit.path("contenu").asString(post.getContenu());
            return new TraductionResult(titre, contenu, code);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Impossible de traduire la publication pour le moment.", e);
        }
    }
}
