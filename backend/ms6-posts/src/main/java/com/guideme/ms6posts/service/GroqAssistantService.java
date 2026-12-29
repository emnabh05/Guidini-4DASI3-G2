package com.guideme.ms6posts.service;

import com.guideme.ms6posts.entity.Commentaire;
import com.guideme.ms6posts.entity.Post;
import com.guideme.ms6posts.exception.ResourceNotFoundException;
import com.guideme.ms6posts.repository.CommentaireRepository;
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
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class GroqAssistantService {

    public record ResumeCommentaires(
            String resume,
            List<String> pointsForts,
            List<String> pointsFaibles,
            List<String> conseilsPratiques
    ) {}

    public record BrouillonPost(String titre, String contenu) {}

    private final PostRepository postRepository;
    private final CommentaireRepository commentaireRepository;
    private final JsonMapper mapper;
    private final String apiKey;
    private final String model;
    private final String apiUrl;
    private final HttpClient httpClient;

    public GroqAssistantService(
            PostRepository postRepository,
            CommentaireRepository commentaireRepository,
            JsonMapper mapper,
            @Value("${ms6.groq.api-key:}") String apiKey,
            @Value("${ms6.groq.model:openai/gpt-oss-20b}") String model,
            @Value("${ms6.groq.url:https://api.groq.com/openai/v1/chat/completions}") String apiUrl) {
        this.postRepository = postRepository;
        this.commentaireRepository = commentaireRepository;
        this.mapper = mapper;
        this.apiKey = apiKey != null ? apiKey.trim() : "";
        this.model = model;
        this.apiUrl = apiUrl;
        this.httpClient = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(10))
                .build();
    }

    public ResumeCommentaires resumerPost(Long idPost) {
        verifierCle();
        Post post = postRepository.findById(idPost)
                .orElseThrow(() -> new ResourceNotFoundException("Post " + idPost + " introuvable"));
        String contenu = post.getContenu() != null ? post.getContenu().trim() : "";
        if (contenu.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Cette publication n'a pas de description à résumer.");
        }

        String texte = "Titre: " + (post.getTitre() != null ? post.getTitre() : "") + "\n"
                + "Description: " + contenu;

        String systemPrompt = "Tu es un assistant communautaire de voyage en Tunisie (Guidini). "
                + "Résume la description de cette publication de manière claire et concise. "
                + "Réponds UNIQUEMENT en JSON valide en français avec les clés exactes : "
                + "'resume' (une phrase courte de synthèse), "
                + "'pointsForts' (liste courte de points clés/positifs, peut être vide), "
                + "'pointsFaibles' (liste courte de limites/avertissements mentionnés, peut être vide), "
                + "'conseilsPratiques' (liste courte d'infos ou conseils pratiques mentionnés, peut être vide). "
                + "N'invente aucune information absente de la publication.";

        JsonNode json = appelerGroqJson(systemPrompt, texte, 0.2);
        return new ResumeCommentaires(
                json.path("resume").asString(""),
                extraireListe(json.path("pointsForts")),
                extraireListe(json.path("pointsFaibles")),
                extraireListe(json.path("conseilsPratiques"))
        );
    }

    public ResumeCommentaires resumerCommentaires(Long idPost) {
        verifierCle();
        Post post = postRepository.findById(idPost)
                .orElseThrow(() -> new ResourceNotFoundException("Post " + idPost + " introuvable"));
        List<Commentaire> commentaires = commentaireRepository.findByIdPostOrderByDateCreationAsc(idPost);
        if (commentaires.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Aucun commentaire à résumer pour cette publication.");
        }

        // Index par id pour indiquer le fil imbriqué à l'IA
        Map<Long, Commentaire> parId = new HashMap<>();
        for (Commentaire c : commentaires) {
            parId.put(c.getIdCommentaire(), c);
        }

        StringBuilder fil = new StringBuilder();
        fil.append("Publication: ").append(post.getTitre()).append("\n");
        fil.append("Contenu: ").append(post.getContenu()).append("\n\n");
        fil.append("Commentaires:\n");
        for (Commentaire c : commentaires) {
            int niveau = calculerNiveau(c, parId);
            String indent = "  ".repeat(Math.min(niveau, 4));
            String auteur = ((c.getAuteurPrenom() != null ? c.getAuteurPrenom() : "") + " "
                    + (c.getAuteurNom() != null ? c.getAuteurNom() : "")).trim();
            if (auteur.isEmpty()) {
                auteur = "Utilisateur #" + c.getIdAuteur();
            }
            fil.append(indent).append("- ").append(auteur).append(": ").append(c.getContenu()).append("\n");
        }

        String systemPrompt = "Tu es un assistant communautaire de voyage en Tunisie (Guidini). "
                + "Résume l'ensemble du fil de commentaires (y compris les réponses imbriquées). "
                + "Réponds UNIQUEMENT en JSON valide en français avec les clés exactes : "
                + "'resume' (une phrase courte de synthèse), "
                + "'pointsForts' (liste de chaînes, peut être vide), "
                + "'pointsFaibles' (liste de chaînes, peut être vide), "
                + "'conseilsPratiques' (liste de chaînes, peut être vide). "
                + "N'invente aucune information absente des commentaires.";

        JsonNode json = appelerGroqJson(systemPrompt, fil.toString(), 0.2);
        return new ResumeCommentaires(
                json.path("resume").asString(""),
                extraireListe(json.path("pointsForts")),
                extraireListe(json.path("pointsFaibles")),
                extraireListe(json.path("conseilsPratiques"))
        );
    }

    public BrouillonPost genererBrouillon(String idee) {
        verifierCle();
        String texte = idee == null ? "" : idee.trim();
        if (texte.length() < 5) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Décrivez brièvement votre idée (au moins 5 caractères).");
        }
        if (texte.length() > 500) {
            texte = texte.substring(0, 500);
        }

        String systemPrompt = "Tu es un assistant de rédaction pour la communauté de voyageurs Guidini (tourisme en Tunisie). "
                + "À partir de l'idée de l'utilisateur, génère un titre accrocheur (court, max 80 caractères) "
                + "et un paragraphe de description engageant, naturel et bien structuré (3 à 5 phrases). "
                + "Écris dans la même langue que l'idée de l'utilisateur (français par défaut si ambigu). "
                + "Réponds UNIQUEMENT en JSON valide avec les clés exactes : 'titre' et 'contenu'.";

        JsonNode json = appelerGroqJson(systemPrompt, texte, 0.7);
        String titre = json.path("titre").asString("").trim();
        String contenu = json.path("contenu").asString("").trim();
        if (titre.isEmpty() || contenu.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Le service IA n'a pas retourné un brouillon valide.");
        }
        return new BrouillonPost(titre, contenu);
    }

    private void verifierCle() {
        if (apiKey.isBlank()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Service IA non configuré (clé GROQ_API_KEY manquante).");
        }
    }

    private JsonNode appelerGroqJson(String systemPrompt, String userContent, double temperature) {
        try {
            String payload = mapper.writeValueAsString(Map.of(
                    "model", model,
                    "temperature", temperature,
                    "response_format", Map.of("type", "json_object"),
                    "messages", List.of(
                            Map.of("role", "system", "content", systemPrompt),
                            Map.of("role", "user", "content", userContent)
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
                        "Erreur du service IA (HTTP " + response.statusCode() + ").");
            }

            JsonNode root = mapper.readTree(response.body());
            String content = root.path("choices").path(0).path("message").path("content").asString("");
            return mapper.readTree(content);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.BAD_GATEWAY,
                    "Impossible de contacter le service IA pour le moment.", e);
        }
    }

    private static int calculerNiveau(Commentaire c, Map<Long, Commentaire> parId) {
        int niveau = 0;
        Long parentId = c.getIdCommentaireParent();
        while (parentId != null && niveau < 5) {
            Commentaire parent = parId.get(parentId);
            if (parent == null) break;
            niveau++;
            parentId = parent.getIdCommentaireParent();
        }
        return niveau;
    }

    private static List<String> extraireListe(JsonNode node) {
        List<String> items = new ArrayList<>();
        if (node != null && node.isArray()) {
            for (JsonNode n : node) {
                String s = n.asString("").trim();
                if (!s.isEmpty()) items.add(s);
            }
        }
        return items;
    }
}
