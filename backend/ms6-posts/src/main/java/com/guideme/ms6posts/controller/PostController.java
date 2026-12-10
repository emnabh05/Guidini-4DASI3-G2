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
import com.guideme.ms6posts.service.PostService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/posts")
public class PostController {

    private final PostService postService;
    private final CommentaireService commentaireService;

    public PostController(PostService postService, CommentaireService commentaireService) {
        this.postService = postService;
        this.commentaireService = commentaireService;
    }

    @PostMapping
    public ResponseEntity<PostResponse> creer(
            @Valid @RequestBody PostRequest req,
            @RequestHeader(value = "X-User-Id", required = false) Long headerUserId) {
        PostRequest effectif = headerUserId != null
                ? new PostRequest(headerUserId, req.titre(), req.contenu(), req.imageUrl(), req.statut(),
                        req.auteurNom(), req.auteurPrenom(), req.auteurRole())
                : req;
        return ResponseEntity.status(HttpStatus.CREATED).body(postService.creerPost(effectif));
    }

    @GetMapping
    public List<PostResponse> lister(
            @RequestParam(required = false) StatutPost statut,
            @RequestParam(required = false) Long viewerId,
            @RequestParam(required = false) PorteePosts portee,
            @RequestHeader(value = "X-User-Id", required = false) Long headerUserId) {
        return postService.getPosts(statut, viewerId != null ? viewerId : headerUserId, portee);
    }

    @GetMapping("/auteur/{idAuteur}")
    public List<PostResponse> parAuteur(
            @PathVariable Long idAuteur,
            @RequestParam(required = false) Long viewerId,
            @RequestHeader(value = "X-User-Id", required = false) Long headerUserId) {
        return postService.getPostsAuteur(idAuteur, viewerId != null ? viewerId : headerUserId);
    }

    @GetMapping("/{id}")
    public PostResponse parId(
            @PathVariable Long id,
            @RequestParam(required = false) Long viewerId,
            @RequestHeader(value = "X-User-Id", required = false) Long headerUserId) {
        return postService.getPost(id, viewerId != null ? viewerId : headerUserId);
    }

    @PutMapping("/{id}")
    public PostResponse modifier(
            @PathVariable Long id,
            @Valid @RequestBody PostUpdateRequest req,
            @RequestParam(required = false) Long idDemandeur,
            @RequestHeader(value = "X-User-Id", required = false) Long headerUserId) {
        return postService.modifierPost(id, req, headerUserId != null ? headerUserId : idDemandeur);
    }

    @PatchMapping("/{id}/statut")
    public PostResponse changerStatut(
            @PathVariable Long id,
            @Valid @RequestBody StatutRequest req,
            @RequestParam(required = false) Long idDemandeur,
            @RequestHeader(value = "X-User-Id", required = false) Long headerUserId) {
        return postService.changerStatut(id, req.statut(), headerUserId != null ? headerUserId : idDemandeur);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> supprimer(
            @PathVariable Long id,
            @RequestParam(required = false) Long idDemandeur,
            @RequestHeader(value = "X-User-Id", required = false) Long headerUserId,
            @RequestHeader(value = "X-User-Role", required = false) String headerUserRole) {
        postService.supprimerPost(id, headerUserId != null ? headerUserId : idDemandeur, headerUserRole);
        return ResponseEntity.noContent().build();
    }

    // ---------- commentaires d'un post ----------

    @PostMapping("/{idPost}/commentaires")
    public ResponseEntity<CommentaireResponse> commenter(
            @PathVariable Long idPost,
            @Valid @RequestBody CommentaireRequest req,
            @RequestHeader(value = "X-User-Id", required = false) Long headerUserId) {
        CommentaireRequest effectif = headerUserId != null
                ? new CommentaireRequest(headerUserId, req.contenu(), req.idCommentaireParent(),
                        req.auteurNom(), req.auteurPrenom(), req.auteurRole())
                : req;
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(commentaireService.ajouterCommentaire(idPost, effectif));
    }

    @GetMapping("/{idPost}/commentaires")
    public List<CommentaireResponse> commentaires(@PathVariable Long idPost) {
        return commentaireService.getCommentairesPost(idPost);
    }
}
