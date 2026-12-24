package com.guideme.ms3_reservations_payments.config;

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
import java.util.function.Predicate;
import org.springframework.http.MediaType;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * Un access token reste valide jusqu'a son expiration meme si le compte est suspendu ou n'est pas encore valide.
 * Pour les operations concernees, ce filtre interroge MS1 (qui fait foi sur le statut) avec le jeton de l'utilisateur,
 * et refuse tout compte qui n'est pas ACTIF. Resultat mis en cache {@code ttl} (compromis charge / delai de prise
 * en compte d'une suspension). Si MS1 ne repond pas : refus (503), jamais d'acces par defaut.
 * Volontairement PAS un @Component (sinon enregistre comme filtre servlet avant l'authentification) : construit par SecurityConfig.
 */
public class ComptesActifsFilter extends OncePerRequestFilter {

    /** Compte tel que MS1 le decrit (GET /api/utilisateurs/me). */
    public record Compte(Long idUtilisateur, String role, String statut) {}

    /** Appel a MS1 avec le jeton de l'appelant. */
    public interface Annuaire {
        Compte moi();
    }

    private record Entree(Compte compte, long expiration) {}

    private final Annuaire annuaire;
    private final Predicate<HttpServletRequest> concerne;
    private final long ttlMs;
    private final Map<String, Entree> cache = new ConcurrentHashMap<>();

    public ComptesActifsFilter(Annuaire annuaire, Predicate<HttpServletRequest> concerne, Duration ttl) {
        this.annuaire = annuaire;
        this.concerne = concerne;
        this.ttlMs = ttl.toMillis();
    }

    /** Operations qui modifient des donnees (la lecture n'est pas concernee). */
    public static boolean ecriture(HttpServletRequest r) {
        String m = r.getMethod();
        return !(m.equals("GET") || m.equals("HEAD") || m.equals("OPTIONS"));
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        if (!(a instanceof JwtAuthenticationToken jeton) || !concerne.test(request)) {
            chain.doFilter(request, response);
            return;
        }
        Compte compte;
        try {
            compte = compte(jeton.getToken().getSubject());
        } catch (FeignException ex) {
            if (ex.status() == 403) refuser(response, 403, "Compte suspendu, desactive ou inconnu.");
            else if (ex.status() == 401) refuser(response, 401, "Authentification requise ou jeton invalide ou expire.");
            else refuser(response, 503, "Verification du compte impossible, reessayez plus tard.");
            return;
        } catch (RuntimeException ex) {
            refuser(response, 503, "Verification du compte impossible, reessayez plus tard.");
            return;
        }
        Long idJeton = jeton.getToken().getClaim("guidini_id") instanceof Number n ? n.longValue() : null;
        if (!"ACTIF".equals(compte.statut()) || !Objects.equals(compte.idUtilisateur(), idJeton)) {
            refuser(response, 403, "Compte non actif (validation en attente, suspendu ou desactive).");
            return;
        }
        chain.doFilter(request, response);
    }

    private Compte compte(String sub) {
        long maintenant = System.currentTimeMillis();
        Entree e = cache.get(sub);
        if (e != null && e.expiration() > maintenant) return e.compte();
        Compte c = annuaire.moi();
        if (cache.size() > 10_000) cache.clear();
        cache.put(sub, new Entree(c, maintenant + ttlMs));
        return c;
    }

    private static void refuser(HttpServletResponse response, int statut, String detail) throws IOException {
        response.setStatus(statut);
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.getWriter().write("{\"status\":" + statut + ",\"detail\":\"" + detail + "\"}");
    }
}
