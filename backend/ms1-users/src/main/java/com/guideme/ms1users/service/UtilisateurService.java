package com.guideme.ms1users.service;

import com.guideme.ms1users.dto.UtilisateurRequest;
import com.guideme.ms1users.dto.UtilisateurResponse;
import com.guideme.ms1users.entity.Role;
import com.guideme.ms1users.entity.StatutUtilisateur;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.exception.EmailAlreadyUsedException;
import com.guideme.ms1users.exception.ResourceNotFoundException;
import com.guideme.ms1users.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

@Service
@RequiredArgsConstructor
@Transactional
public class UtilisateurService {

    private final UtilisateurRepository repository;
    private final PasswordEncoder passwordEncoder;

    public UtilisateurResponse create(UtilisateurRequest req) {
        if (req.motDePasse() == null || req.motDePasse().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Le mot de passe est obligatoire (6 caractères minimum)");
        }
        if (req.role() == Role.ADMIN && !isAdmin()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Seul un administrateur peut créer un compte ADMIN");
        }
        if (repository.existsByEmail(req.email())) {
            throw new EmailAlreadyUsedException(req.email());
        }
        Utilisateur u = Utilisateur.builder()
                .nom(req.nom())
                .prenom(req.prenom())
                .email(req.email())
                .telephone(req.telephone())
                .motDePasse(passwordEncoder.encode(req.motDePasse()))
                .role(req.role())
                .statut(statutInitial(req.role()))
                .build();
        return toResponse(repository.save(u));
    }

    @Transactional(readOnly = true)
    public UtilisateurResponse getById(Long id) {
        return toResponse(findOrThrow(id));
    }

    @Transactional(readOnly = true)
    public List<UtilisateurResponse> getAll() {
        return repository.findAll().stream().map(this::toResponse).toList();
    }

    public UtilisateurResponse update(Long id, UtilisateurRequest req) {
        Utilisateur u = findOrThrow(id);
        if (!isAdmin() && !u.getEmail().equals(currentEmail())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez modifier que votre compte");
        }
        if (!isAdmin() && req.role() != u.getRole()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas changer le rôle");
        }
        if (repository.existsByEmailAndIdUtilisateurNot(req.email(), id)) {
            throw new EmailAlreadyUsedException(req.email());
        }
        u.setNom(req.nom());
        u.setPrenom(req.prenom());
        u.setEmail(req.email());
        u.setTelephone(req.telephone());
        u.setRole(req.role());
        if (req.motDePasse() != null && !req.motDePasse().isBlank()) {
            u.setMotDePasse(passwordEncoder.encode(req.motDePasse()));
        }
        return toResponse(repository.save(u));
    }

    public void delete(Long id) {
        repository.delete(findOrThrow(id));
    }

    // Touriste / Admin : actif direct. Guide / Chauffeur / Prestataire : validation des documents d'abord.
    private StatutUtilisateur statutInitial(Role role) {
        return (role == Role.TOURISTE || role == Role.ADMIN)
                ? StatutUtilisateur.ACTIF
                : StatutUtilisateur.EN_ATTENTE_VALIDATION;
    }

    private boolean isAdmin() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        return a != null && a.getAuthorities().stream()
                .anyMatch(g -> g.getAuthority().equals("ROLE_ADMIN"));
    }

    private String currentEmail() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        return a == null ? null : a.getName();
    }

    private Utilisateur findOrThrow(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur introuvable : " + id));
    }

    private UtilisateurResponse toResponse(Utilisateur u) {
        return new UtilisateurResponse(u.getIdUtilisateur(), u.getNom(), u.getPrenom(), u.getEmail(),
                u.getTelephone(), u.getRole(), u.getStatut(), u.getDateCreation(), u.getDateMaj());
    }
}