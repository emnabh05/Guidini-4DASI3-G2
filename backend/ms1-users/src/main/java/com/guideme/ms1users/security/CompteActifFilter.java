package com.guideme.ms1users.security;

import com.guideme.ms1users.entity.StatutUtilisateur;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.repository.UtilisateurRepository;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Optional;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Apres validation du JWT : rattache le jeton au compte Guidini (guidini_id + keycloakId = sub) et refuse les
 * comptes suspendus ou desactives meme si leur access token n'a pas encore expire.
 * Volontairement PAS un @Component : Spring Boot l'enregistrerait comme filtre servlet avant l'authentification (et
 * OncePerRequestFilter ne s'executerait alors plus dans la chaine de securite). Il est construit par SecurityConfig.
 * EN_ATTENTE_VALIDATION et REFUSE restent authentifies (depot des documents) : leurs droits metier sont limites ailleurs.
 */
public class CompteActifFilter extends OncePerRequestFilter {

    private final UtilisateurRepository repository;

    public CompteActifFilter(UtilisateurRepository repository) {
        this.repository = repository;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (a instanceof JwtAuthenticationToken jeton) {
            Optional<Utilisateur> compte = resoudre(jeton.getToken());
            if (compte.isEmpty() && premiereConnexion(request, jeton.getToken())) {
                chain.doFilter(request, response);
                return;
            }
            if (compte.isEmpty()) {
                refuser(response, "Aucun compte Guidini n'est associe a ce jeton.");
                return;
            }
            StatutUtilisateur statut = compte.get().getStatut();
            if (statut == StatutUtilisateur.SUSPENDU || statut == StatutUtilisateur.DESACTIVE) {
                refuser(response, "Compte suspendu ou desactive.");
                return;
            }
            request.setAttribute(AccesUtilisateur.ATTRIBUT, compte.get());
        }
        chain.doFilter(request, response);
    }

    /** Seule route ouverte a un jeton valide sans compte Guidini : elle cree ce compte (connexion avec Google). */
    private static boolean premiereConnexion(HttpServletRequest request, Jwt jwt) {
        return "POST".equals(request.getMethod()) && !jwt.hasClaim("guidini_id")
                && "/api/utilisateurs/premiere-connexion".equals(request.getRequestURI());
    }

    /** Le lien est strict : l'identifiant du jeton doit correspondre au keycloakId enregistre (jamais l'email). */
    Optional<Utilisateur> resoudre(Jwt jwt) {
        String sub = jwt.getSubject();
        Object claim = jwt.getClaim("guidini_id");
        if (sub == null) {
            return Optional.empty();
        }
        if (claim instanceof Number n) {
            return repository.findById(n.longValue()).filter(u -> sub.equals(u.getKeycloakId()));
        }
        return repository.findByKeycloakId(sub);
    }

    private static void refuser(HttpServletResponse response, String detail) throws IOException {
        response.setStatus(HttpServletResponse.SC_FORBIDDEN);
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"status\":403,\"detail\":\"" + detail + "\"}");
    }
}
