package com.guideme.ms6posts.service;

import com.guideme.ms6posts.dto.AuteurInfo;
import com.guideme.ms6posts.dto.PostRequest;
import com.guideme.ms6posts.dto.PostResponse;
import com.guideme.ms6posts.dto.PostUpdateRequest;
import com.guideme.ms6posts.entity.Post;
import com.guideme.ms6posts.enums.PorteePosts;
import com.guideme.ms6posts.enums.StatutPost;
import com.guideme.ms6posts.exception.ConflictException;
import com.guideme.ms6posts.exception.ForbiddenException;
import com.guideme.ms6posts.exception.ResourceNotFoundException;
import com.guideme.ms6posts.exception.UnauthorizedException;
import com.guideme.ms6posts.repository.CommentaireRepository;
import com.guideme.ms6posts.repository.PostRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

@Service
public class PostService {

    private final PostRepository postRepository;
    private final CommentaireRepository commentaireRepository;
    private final AuteurService auteurService;

    public PostService(PostRepository postRepository,
                       CommentaireRepository commentaireRepository,
                       AuteurService auteurService) {
        this.postRepository = postRepository;
        this.commentaireRepository = commentaireRepository;
        this.auteurService = auteurService;
    }

    @Transactional
    public PostResponse creerPost(Long idAuteur, PostRequest req) {
        if (idAuteur == null || idAuteur <= 0) {
            throw new UnauthorizedException("Authentification requise.");
        }
        AuteurInfo auteur = auteurService.verifierEtResoudre(idAuteur, req.auteurNom(), req.auteurPrenom(), req.auteurRole());
        Post post = new Post();
        post.setIdAuteur(idAuteur);
        post.setAuteurNom(auteur.nom());
        post.setAuteurPrenom(auteur.prenom());
        post.setAuteurRole(auteur.role());
        post.setTitre(req.titre());
        post.setContenu(req.contenu());
        post.setImageUrl(req.imageUrl());
        post.setStatut(req.statut() != null ? req.statut() : StatutPost.PUBLIE);
        post.setDateCreation(LocalDateTime.now());
        return PostResponse.from(postRepository.save(post), auteur, 0L);
    }

    @Transactional(readOnly = true)
    public List<PostResponse> getPosts(StatutPost statut, Long viewerId, PorteePosts portee) {
        PorteePosts scope = portee != null ? portee : PorteePosts.TOUS;
        List<Post> posts = switch (scope) {
            case MIENS -> {
                if (viewerId == null) yield List.of();
                yield statut == null
                        ? postRepository.findByIdAuteurOrderByDateCreationDesc(viewerId)
                        : postRepository.findByIdAuteurAndStatutOrderByDateCreationDesc(viewerId, statut);
            }
            case AUTRES -> {
                if (statut != null && statut != StatutPost.PUBLIE) yield List.of();
                yield viewerId == null
                        ? postRepository.findByStatutOrderByDateCreationDesc(StatutPost.PUBLIE)
                        : postRepository.findByIdAuteurNotAndStatutOrderByDateCreationDesc(viewerId, StatutPost.PUBLIE);
            }
            case TOUS -> {
                if (viewerId == null) {
                    yield (statut == null || statut == StatutPost.PUBLIE)
                            ? postRepository.findByStatutOrderByDateCreationDesc(StatutPost.PUBLIE)
                            : List.of();
                }
                if (statut == null) {
                    yield postRepository.findFeedVisiblePour(viewerId);
                }
                if (statut == StatutPost.PUBLIE) {
                    yield postRepository.findByStatutOrderByDateCreationDesc(StatutPost.PUBLIE);
                }
                yield postRepository.findByIdAuteurAndStatutOrderByDateCreationDesc(viewerId, statut);
            }
        };
        return enrichir(posts);
    }

    @Transactional(readOnly = true)
    public List<PostResponse> getPostsAuteur(Long idAuteur, Long viewerId) {
        List<Post> posts = (viewerId != null && viewerId.equals(idAuteur))
                ? postRepository.findByIdAuteurOrderByDateCreationDesc(idAuteur)
                : postRepository.findByIdAuteurAndStatutOrderByDateCreationDesc(idAuteur, StatutPost.PUBLIE);
        return enrichir(posts);
    }

    @Transactional(readOnly = true)
    public PostResponse getPost(Long id, Long viewerId) {
        Post post = trouver(id);
        if (post.getStatut() != StatutPost.PUBLIE && (viewerId == null || !viewerId.equals(post.getIdAuteur()))) {
            throw new ForbiddenException("Cette publication n'est pas accessible.");
        }
        AuteurInfo auteur = auteurService.resoudre(
                post.getIdAuteur(), post.getAuteurNom(), post.getAuteurPrenom(), post.getAuteurRole());
        long nbCommentaires = commentaireRepository.countByIdPost(post.getIdPost());
        return PostResponse.from(post, auteur, nbCommentaires);
    }

    @Transactional
    public PostResponse modifierPost(Long id, PostUpdateRequest req, Long demandeurId) {
        Post post = trouver(id);
        verifierProprietaire(post.getIdAuteur(), demandeurId, false, null);
        if (post.getStatut() == StatutPost.ARCHIVE) {
            throw new ConflictException("Impossible de modifier un post ARCHIVE");
        }
        post.setTitre(req.titre());
        post.setContenu(req.contenu());
        post.setImageUrl(req.imageUrl());
        post.setDateModification(LocalDateTime.now());
        Post saved = postRepository.save(post);
        AuteurInfo auteur = auteurService.resoudre(
                saved.getIdAuteur(), saved.getAuteurNom(), saved.getAuteurPrenom(), saved.getAuteurRole());
        long nbCommentaires = commentaireRepository.countByIdPost(saved.getIdPost());
        return PostResponse.from(saved, auteur, nbCommentaires);
    }

    @Transactional
    public PostResponse changerStatut(Long id, StatutPost statut, Long demandeurId) {
        Post post = trouver(id);
        verifierProprietaire(post.getIdAuteur(), demandeurId, false, null);
        if (post.getStatut() == statut) {
            throw new ConflictException("Le post est déjà " + statut);
        }
        post.setStatut(statut);
        post.setDateModification(LocalDateTime.now());
        Post saved = postRepository.save(post);
        AuteurInfo auteur = auteurService.resoudre(
                saved.getIdAuteur(), saved.getAuteurNom(), saved.getAuteurPrenom(), saved.getAuteurRole());
        long nbCommentaires = commentaireRepository.countByIdPost(saved.getIdPost());
        return PostResponse.from(saved, auteur, nbCommentaires);
    }

    /** Incrémente ou décrémente le compteur de likes d'un post (accessible à tous). */
    @Transactional
    public PostResponse modifierLike(Long id, int delta) {
        Post post = trouver(id);
        post.setNombreLikes(Math.max(0, post.getNombreLikes() + delta));
        Post saved = postRepository.save(post);
        AuteurInfo auteur = auteurService.resoudre(
                saved.getIdAuteur(), saved.getAuteurNom(), saved.getAuteurPrenom(), saved.getAuteurRole());
        long nbCommentaires = commentaireRepository.countByIdPost(saved.getIdPost());
        return PostResponse.from(saved, auteur, nbCommentaires);
    }

    /** Supprime le post et tous ses commentaires. */
    @Transactional
    public void supprimerPost(Long id, Long demandeurId, String demandeurRole) {
        Post post = trouver(id);
        verifierProprietaire(post.getIdAuteur(), demandeurId, true, demandeurRole);
        commentaireRepository.deleteAll(commentaireRepository.findByIdPost(id));
        postRepository.delete(post);
    }

    Post trouver(Long id) {
        return postRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Post " + id + " introuvable"));
    }

    private List<PostResponse> enrichir(List<Post> posts) {
        if (posts.isEmpty()) return List.of();
        Map<Long, AuteurInfo> auteurs = auteurService.resoudreTous(posts.stream().map(Post::getIdAuteur).toList());
        Map<Long, Long> counts = new HashMap<>();
        List<Long> postIds = posts.stream().map(Post::getIdPost).toList();
        for (Object[] row : commentaireRepository.compterParPosts(postIds)) {
            counts.put((Long) row[0], (Long) row[1]);
        }
        return posts.stream().map(p -> {
            AuteurInfo auteur = auteurs.getOrDefault(
                    p.getIdAuteur(),
                    AuteurInfo.of(p.getIdAuteur(), p.getAuteurNom(), p.getAuteurPrenom(), p.getAuteurRole()));
            return PostResponse.from(p, auteur, counts.getOrDefault(p.getIdPost(), 0L));
        }).toList();
    }

    private static void verifierProprietaire(Long idAuteur, Long demandeurId, boolean autoriserAdmin, String role) {
        if (demandeurId == null || demandeurId <= 0) {
            throw new UnauthorizedException("Authentification requise.");
        }
        if (autoriserAdmin && "ADMIN".equalsIgnoreCase(role)) return;
        if (!demandeurId.equals(idAuteur)) {
            throw new ForbiddenException("Action réservée à l'auteur de cette publication.");
        }
    }
}
