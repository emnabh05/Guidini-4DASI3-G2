package com.guideme.ms6posts.controller;

import com.guideme.ms6posts.dto.CommentaireRequest;
import com.guideme.ms6posts.dto.CommentaireResponse;
import com.guideme.ms6posts.dto.PostRequest;
import com.guideme.ms6posts.dto.PostResponse;
import com.guideme.ms6posts.dto.PostUpdateRequest;
import com.guideme.ms6posts.dto.StatutRequest;
import com.guideme.ms6posts.enums.PorteePosts;
import com.guideme.ms6posts.enums.StatutPost;
import com.guideme.ms6posts.service.CommentaireService;
import com.guideme.ms6posts.service.GroqAssistantService;
import com.guideme.ms6posts.service.PostService;
import com.guideme.ms6posts.service.TraductionService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.Resource;
import org.springframework.core.io.UrlResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.nio.file.StandardCopyOption;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

@RestController
@RequestMapping("/api/posts")
public class PostController {

    private static final Set<String> EXTENSIONS_IMAGE = Set.of(".png", ".jpg", ".jpeg", ".gif", ".webp");

    private final PostService postService;
    private final CommentaireService commentaireService;
    private final Path uploadsDir;

    @Autowired(required = false)
    private TraductionService traductionService;

    @Autowired(required = false)
    private GroqAssistantService groqAssistantService;

    public PostController(PostService postService, CommentaireService commentaireService) {
        this(postService, commentaireService, "uploads/posts");
    }

    @Autowired
    public PostController(
            PostService postService,
            CommentaireService commentaireService,
            @Value("${ms6.uploads.dir:uploads/posts}") String uploadsDir) {
        this.postService = postService;
        this.commentaireService = commentaireService;
        this.uploadsDir = Paths.get(uploadsDir).toAbsolutePath().normalize();
    }

    @PostMapping(value = "/images", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<Map<String, String>> televerserImage(@RequestParam("file") MultipartFile file) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Aucun fichier image fourni.");
        }
        String contentType = file.getContentType();
        if (contentType == null || !contentType.startsWith("image/")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Le fichier doit être une image.");
        }
        String ext = extensionSure(file.getOriginalFilename(), contentType);
        String nomFichier = UUID.randomUUID() + ext;
        try {
            Files.createDirectories(uploadsDir);
            Path cible = uploadsDir.resolve(nomFichier).normalize();
            Files.copy(file.getInputStream(), cible, StandardCopyOption.REPLACE_EXISTING);
            return ResponseEntity.status(HttpStatus.CREATED)
                    .body(Map.of("url", "/api/posts/images/" + nomFichier));
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Impossible d'enregistrer l'image.", e);
        }
    }

    @GetMapping("/images/{filename:.+}")
    public ResponseEntity<Resource> lireImage(@PathVariable String filename) {
        String nom = Paths.get(filename).getFileName().toString();
        Path fichier = uploadsDir.resolve(nom).normalize();
        if (!fichier.startsWith(uploadsDir) || !Files.isRegularFile(fichier)) {
            return ResponseEntity.notFound().build();
        }
        try {
            Resource res = new UrlResource(fichier.toUri());
            String mime = Files.probeContentType(fichier);
            MediaType type = mime != null ? MediaType.parseMediaType(mime) : MediaType.APPLICATION_OCTET_STREAM;
            return ResponseEntity.ok().contentType(type).body(res);
        } catch (IOException e) {
            return ResponseEntity.internalServerError().build();
        }
    }

    private static String extensionSure(String originalName, String contentType) {
        if (originalName != null) {
            int dot = originalName.lastIndexOf('.');
            if (dot >= 0) {
                String ext = originalName.substring(dot).toLowerCase();
                if (EXTENSIONS_IMAGE.contains(ext)) {
                    return ext;
                }
            }
        }
        return switch (contentType.toLowerCase()) {
            case "image/png" -> ".png";
            case "image/gif" -> ".gif";
            case "image/webp" -> ".webp";
            default -> ".jpg";
        };
    }

    @PostMapping
    public ResponseEntity<PostResponse> creer(
            @Valid @RequestBody PostRequest req,
            HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(postService.creerPost(AccesUtilisateur.identifiant(request), req));
    }

    @GetMapping
    public List<PostResponse> lister(
            @RequestParam(required = false) StatutPost statut,
            @RequestParam(required = false) Long viewerId,
            @RequestParam(required = false) PorteePosts portee,
            HttpServletRequest request) {
        return postService.getPosts(statut, AccesUtilisateur.identifiantOptionnel(request, viewerId), portee);
    }

    @GetMapping("/auteur/{idAuteur}")
    public List<PostResponse> parAuteur(
            @PathVariable Long idAuteur,
            @RequestParam(required = false) Long viewerId,
            HttpServletRequest request) {
        return postService.getPostsAuteur(idAuteur, AccesUtilisateur.identifiantOptionnel(request, viewerId));
    }

    @GetMapping("/{id}")
    public PostResponse parId(
            @PathVariable Long id,
            @RequestParam(required = false) Long viewerId,
            HttpServletRequest request) {
        return postService.getPost(id, AccesUtilisateur.identifiantOptionnel(request, viewerId));
    }

    @PutMapping("/{id}")
    public PostResponse modifier(
            @PathVariable Long id,
            @Valid @RequestBody PostUpdateRequest req,
            HttpServletRequest request) {
        return postService.modifierPost(id, req, AccesUtilisateur.identifiant(request));
    }

    @PatchMapping("/{id}/statut")
    public PostResponse changerStatut(
            @PathVariable Long id,
            @Valid @RequestBody StatutRequest req,
            HttpServletRequest request) {
        return postService.changerStatut(id, req.statut(), AccesUtilisateur.identifiant(request));
    }

    @PostMapping("/generer-brouillon")
    public GroqAssistantService.BrouillonPost genererBrouillon(@RequestBody Map<String, String> body) {
        if (groqAssistantService == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service IA indisponible.");
        }
        String idee = body != null ? body.get("idee") : null;
        return groqAssistantService.genererBrouillon(idee);
    }

    @PostMapping("/{id}/resumer")
    public GroqAssistantService.ResumeCommentaires resumerPost(@PathVariable Long id) {
        if (groqAssistantService == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service IA indisponible.");
        }
        return groqAssistantService.resumerPost(id);
    }

    @PostMapping("/{id}/resumer-commentaires")
    public GroqAssistantService.ResumeCommentaires resumerCommentaires(@PathVariable Long id) {
        if (groqAssistantService == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service IA indisponible.");
        }
        return groqAssistantService.resumerCommentaires(id);
    }

    @PostMapping("/{id}/traduire")
    public TraductionService.TraductionResult traduire(
            @PathVariable Long id,
            @RequestBody Map<String, String> body) {
        if (traductionService == null) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Service de traduction indisponible.");
        }
        String langue = body != null ? body.get("langue") : null;
        return traductionService.traduirePost(id, langue);
    }

    @PostMapping("/{id}/like")
    public PostResponse liker(@PathVariable Long id) {
        return postService.modifierLike(id, 1);
    }

    @DeleteMapping("/{id}/like")
    public PostResponse retirerLike(@PathVariable Long id) {
        return postService.modifierLike(id, -1);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(
            @PathVariable Long id,
            HttpServletRequest request) {
        postService.supprimerPost(id, AccesUtilisateur.identifiant(request), AccesUtilisateur.role(request));
        return ResponseEntity.noContent().build();
    }

    // ---------- commentaires d'un post ----------

    @PostMapping("/{idPost}/commentaires")
    public ResponseEntity<CommentaireResponse> commenter(
            @PathVariable Long idPost,
            @Valid @RequestBody CommentaireRequest req,
            HttpServletRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(commentaireService.ajouterCommentaire(idPost, AccesUtilisateur.identifiant(request), req));
    }

    @GetMapping("/{idPost}/commentaires")
    public List<CommentaireResponse> commentaires(@PathVariable Long idPost) {
        return commentaireService.getCommentairesPost(idPost);
    }
}
