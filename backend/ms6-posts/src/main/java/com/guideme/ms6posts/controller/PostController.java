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
import jakarta.servlet.http.HttpServletRequest;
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
