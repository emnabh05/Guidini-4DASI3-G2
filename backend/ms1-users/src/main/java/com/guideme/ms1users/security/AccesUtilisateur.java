package com.guideme.ms1users.security;

import com.guideme.ms1users.entity.Utilisateur;
import java.util.Objects;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Identite de l'appelant pour les regles de propriete ({@code @PreAuthorize("@acces.proprietaireOuAdmin(#id)")}).
 * Le compte Guidini a ete resolu et verifie en base par {@link CompteActifFilter} (jamais deduit d'un en-tete).
 */
@Component("acces")
public class AccesUtilisateur {

    static final String ATTRIBUT = AccesUtilisateur.class.getName() + ".utilisateur";

    public boolean estAdmin() {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        return a != null && a.getAuthorities().stream().anyMatch(g -> g.getAuthority().equals("ROLE_ADMIN"));
    }

    /** Identifiant metier (numerique) de l'appelant, ou null si aucun compte Guidini n'a ete resolu. */
    public Long idCourant() {
        Utilisateur u = courant();
        return u == null ? null : u.getIdUtilisateur();
    }

    public Utilisateur courant() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes r) {
            return (Utilisateur) r.getRequest().getAttribute(ATTRIBUT);
        }
        return null;
    }

    public boolean proprietaire(Long idUtilisateur) {
        Long id = idCourant();
        return id != null && Objects.equals(id, idUtilisateur);
    }

    public boolean proprietaireOuAdmin(Long idUtilisateur) {
        return estAdmin() || proprietaire(idUtilisateur);
    }
}
