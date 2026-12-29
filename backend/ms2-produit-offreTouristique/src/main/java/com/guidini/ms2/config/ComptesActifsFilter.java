package com.guidini.ms2.config;

import com.guidini.ms2.client.UtilisateurMs1;
import feign.FeignException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import org.springframework.http.MediaType;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Un access token reste valide jusqu'a son expiration meme si le compte est suspendu. Pour toute ecriture (creer,
 * modifier, soumettre, archiver, supprimer, valider...), ce filtre demande donc a MS1, avec le jeton de l'utilisateur,
 * si le compte est ACTIF. Resultat garde {@code ttl} ; si MS1 ne repond pas : 503, jamais d'acces par defaut.
 * Volontairement PAS un @Component (sinon execute avant l'authentification) : construit par SecurityConfig.
 */
public class ComptesActifsFilter extends OncePerRequestFilter {

    private record Entree(UtilisateurMs1 compte, long expiration) {}

    private final Supplier<UtilisateurMs1> ms1;
    private final long ttlMs;
    private final Map<String, Entree> cache = new ConcurrentHashMap<>();

    public ComptesActifsFilter(Supplier<UtilisateurMs1> ms1, Duration ttl) {
        this.ms1 = ms1;
        this.ttlMs = ttl.toMillis();
    }

    /** La lecture n'est pas concernee : le catalogue public ne depend pas de MS1. */
    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String m = request.getMethod();
        return m.equals("GET") || m.equals("HEAD") || m.equals("OPTIONS");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        if (!(SecurityContextHolder.getContext().getAuthentication() instanceof JwtAuthenticationToken jeton)) {
            chain.doFilter(request, response); // anonyme : refuse ensuite par les regles de SecurityConfig
            return;
        }
        UtilisateurMs1 compte;
        try {
            compte = compte(jeton.getToken().getSubject());
        } catch (FeignException.Forbidden ex) {
            refuser(response, 403, "Compte suspendu, desactive ou inconnu.");
            return;
        } catch (FeignException.Unauthorized ex) {
            refuser(response, 401, "Authentification requise ou jeton invalide ou expire.");
            return;
        } catch (RuntimeException ex) {
            refuser(response, 503, "Verification du compte impossible, reessayez plus tard.");
            return;
        }
        if (!"ACTIF".equals(compte.statut()) || !Objects.equals(compte.idUtilisateur(), KeycloakSecurity.idMetier())) {
            refuser(response, 403, "Compte non actif (validation en attente, suspendu ou desactive).");
            return;
        }
        chain.doFilter(request, response);
    }

    private UtilisateurMs1 compte(String sub) {
        long maintenant = System.currentTimeMillis();
        Entree e = cache.get(sub);
        if (e != null && e.expiration() > maintenant) return e.compte();
        UtilisateurMs1 compte = Objects.requireNonNull(ms1.get(), "reponse vide de MS1");
        if (cache.size() > 10_000) cache.clear();
        cache.put(sub, new Entree(compte, maintenant + ttlMs));
        return compte;
    }

    private static void refuser(HttpServletResponse response, int statut, String detail) throws IOException {
        response.setStatus(statut);
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"status\":" + statut + ",\"detail\":\"" + detail + "\"}");
    }
}
