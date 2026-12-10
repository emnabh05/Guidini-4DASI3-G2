package com.guideme.ms4missionsoffers.web;

import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.util.Objects;

@Component
public class AccesMs4 {
    private final JwtParser parser;
    private final HttpServletRequest requete;

    public AccesMs4(HttpServletRequest requete, @Value("${jwt.secret}") String secret) {
        this.requete = requete;
        this.parser = Jwts.parser().verifyWith(Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8))).build();
    }

    public Identite identite() {
        String entete = requete.getHeader("Authorization");
        if (entete != null && entete.regionMatches(true, 0, "Bearer ", 0, 7)) {
            try {
                var claims = parser.parseSignedClaims(entete.substring(7).trim()).getPayload();
                long id = new java.math.BigDecimal(String.valueOf(claims.get("id"))).longValueExact();
                String role = claims.get("role", String.class);
                if (id > 0 && role != null && claims.getExpiration() != null) return new Identite(id, role);
            } catch (JwtException | IllegalArgumentException | ArithmeticException ignore) {
                // Le jeton n’est pas utilisable.
            }
        }
        throw new ResponseStatusException(HttpStatus.UNAUTHORIZED);
    }

    public static void exiger(boolean autorise) {
        if (!autorise) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
    }

    public record Identite(long id, String role) {
        public boolean agence() { return role.equals("PRESTATAIRE"); }

        public boolean professionnel() { return role.equals("GUIDE") || role.equals("CHAUFFEUR"); }

        public boolean est(Long proprietaire) { return Objects.equals(id, proprietaire); }

        public long agence(Long proprietaire) {
            exiger(agence() && est(proprietaire));
            return id;
        }

        public void professionnel(Long proprietaire) {
            exiger(professionnel() && est(proprietaire));
        }
    }
}
