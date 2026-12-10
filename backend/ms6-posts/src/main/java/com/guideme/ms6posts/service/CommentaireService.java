package com.guideme.ms6posts.service;

import com.guideme.ms6posts.dto.AuteurInfo;
import com.guideme.ms6posts.dto.CommentaireRequest;
import com.guideme.ms6posts.dto.CommentaireResponse;
import com.guideme.ms6posts.dto.CommentaireUpdateRequest;
import com.guideme.ms6posts.entity.Commentaire;
import com.guideme.ms6posts.entity.Post;
import com.guideme.ms6posts.enums.StatutPost;
import com.guideme.ms6posts.exception.BadRequestException;
import com.guideme.ms6posts.exception.ConflictException;
import com.guideme.ms6posts.exception.ForbiddenException;
import com.guideme.ms6posts.exception.ResourceNotFoundException;
import com.guideme.ms6posts.exception.UnauthorizedException;
import com.guideme.ms6posts.messaging.CommentaireEventProducer;
import com.guideme.ms6posts.repository.CommentaireRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.Map;

@Service
public class CommentaireService {

    private final CommentaireRepository commentaireRepository;
    private final PostService postService;
    private final AuteurService auteurService;
    private final CommentaireEventProducer eventProducer;

    public CommentaireService(CommentaireRepository commentaireRepository,
                              PostService postService,
                              AuteurService auteurService,
                              CommentaireEventProducer eventProducer) {
        this.commentaireRepository = commentaireRepository;
        this.postService = postService;
        this.auteurService = auteurService;
        this.eventProducer = eventProducer;
    }

    @Transactional
    public CommentaireResponse ajouterCommentaire(Long idPost, Long idAuteur, CommentaireRequest req) {
        if (idAuteur == null || idAuteur <= 0) {
            throw new UnauthorizedException("Authentification requise.");
        }
        Post post = postService.trouver(idPost);
        if (post.getStatut() != StatutPost.PUBLIE) {
            throw new ConflictException("Impossible de commenter un post " + post.getStatut());
        }
        if (req.idCommentaireParent() != null) {
            Commentaire parent = trouver(req.idCommentaireParent());
            if (!parent.getIdPost().equals(idPost)) {
                throw new BadRequestException("Le commentaire parent " + parent.getIdCommentaire()
                        + " n'appartient pas au post " + idPost);
            }
        }

        AuteurInfo auteur = auteurService.verifierEtResoudre(idAuteur, req.auteurNom(), req.auteurPrenom(), req.auteurRole());
        Commentaire commentaire = new Commentaire();
        commentaire.setIdPost(idPost);
        commentaire.setIdAuteur(idAuteur);
        commentaire.setAuteurNom(auteur.nom());
        commentaire.setAuteurPrenom(auteur.prenom());
        commentaire.setAuteurRole(auteur.role());
        commentaire.setContenu(req.contenu());
        commentaire.setIdCommentaireParent(req.idCommentaireParent());
        commentaire.setDateCreation(LocalDateTime.now());
        Commentaire saved = commentaireRepository.save(commentaire);
        eventProducer.publierNouveauCommentaire(post, saved, auteur);
        return CommentaireResponse.from(saved, auteur);
    }

    @Transactional(readOnly = true)
    public List<CommentaireResponse> getCommentairesPost(Long idPost) {
        Post post = postService.trouver(idPost);
        if (post.getStatut() != StatutPost.PUBLIE) {
            return List.of();
        }
        return enrichir(commentaireRepository.findByIdPostOrderByDateCreationAsc(idPost));
    }

    @Transactional(readOnly = true)
    public List<CommentaireResponse> getReponses(Long idCommentaire) {
        trouver(idCommentaire);
        return enrichir(commentaireRepository.findByIdCommentaireParent(idCommentaire));
    }

    @Transactional(readOnly = true)
    public CommentaireResponse getCommentaire(Long id) {
        Commentaire c = trouver(id);
        AuteurInfo auteur = auteurService.resoudre(c.getIdAuteur(), c.getAuteurNom(), c.getAuteurPrenom(), c.getAuteurRole());
        return CommentaireResponse.from(c, auteur);
    }

    @Transactional
    public CommentaireResponse modifierCommentaire(Long id, CommentaireUpdateRequest req, Long demandeurId) {
        Commentaire commentaire = trouver(id);
        verifierProprietaire(commentaire.getIdAuteur(), demandeurId, false, null);
        commentaire.setContenu(req.contenu());
        Commentaire saved = commentaireRepository.save(commentaire);
        AuteurInfo auteur = auteurService.resoudre(
                saved.getIdAuteur(), saved.getAuteurNom(), saved.getAuteurPrenom(), saved.getAuteurRole());
        return CommentaireResponse.from(saved, auteur);
    }

    /** Supprime le commentaire et toutes ses réponses, à tous les niveaux. */
    @Transactional
    public void supprimerCommentaire(Long id, Long demandeurId, String demandeurRole) {
        Commentaire racine = trouver(id);
        verifierProprietaire(racine.getIdAuteur(), demandeurId, true, demandeurRole);
        List<Commentaire> aSupprimer = new ArrayList<>();
        Deque<Commentaire> aParcourir = new ArrayDeque<>();
        aParcourir.push(racine);
        while (!aParcourir.isEmpty()) {
            Commentaire courant = aParcourir.pop();
            aSupprimer.add(courant);
            commentaireRepository.findByIdCommentaireParent(courant.getIdCommentaire())
                    .forEach(aParcourir::push);
        }
        commentaireRepository.deleteAll(aSupprimer);
    }

    Commentaire trouver(Long id) {
        return commentaireRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Commentaire " + id + " introuvable"));
    }

    private List<CommentaireResponse> enrichir(List<Commentaire> commentaires) {
        if (commentaires.isEmpty()) return List.of();
        Map<Long, AuteurInfo> auteurs = auteurService.resoudreTous(
                commentaires.stream().map(Commentaire::getIdAuteur).toList());
        return commentaires.stream().map(c -> {
            AuteurInfo auteur = auteurs.getOrDefault(
                    c.getIdAuteur(),
                    AuteurInfo.of(c.getIdAuteur(), c.getAuteurNom(), c.getAuteurPrenom(), c.getAuteurRole()));
            return CommentaireResponse.from(c, auteur);
        }).toList();
    }

    private static void verifierProprietaire(Long idAuteur, Long demandeurId, boolean autoriserAdmin, String role) {
        if (demandeurId == null || demandeurId <= 0) {
            throw new UnauthorizedException("Authentification requise.");
        }
        if (autoriserAdmin && "ADMIN".equalsIgnoreCase(role)) return;
        if (!demandeurId.equals(idAuteur)) {
            throw new ForbiddenException("Action réservée à l'auteur de ce commentaire.");
        }
    }
}
