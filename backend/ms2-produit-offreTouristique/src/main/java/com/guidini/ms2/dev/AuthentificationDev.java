package com.guidini.ms2.dev;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.InetAddress;
import java.security.Principal;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

/**
 * TEMPORAIRE, profil "dev" uniquement : simule l'utilisateur MS1 a partir des en-tetes
 * X-Dev-User et X-Dev-Role. N'importe qui peut se declarer administrateur : ce filtre
 * n'accepte que les appels de la machine locale et doit etre supprime quand
 * Spring Security / JWT sera branche sur MS1.
 */
@Component
@Profile("dev")
public class AuthentificationDev extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException {
        String id = request.getHeader("X-Dev-User");
        String role = request.getHeader("X-Dev-Role");
        if (id == null || role == null || !InetAddress.getByName(request.getRemoteAddr()).isLoopbackAddress()) {
            chain.doFilter(request, response);
            return;
        }
        chain.doFilter(new HttpServletRequestWrapper(request) {
            @Override
            public Principal getUserPrincipal() {
                return () -> id;
            }

            @Override
            public boolean isUserInRole(String demande) {
                return role.equals(demande);
            }
        }, response);
    }
}
