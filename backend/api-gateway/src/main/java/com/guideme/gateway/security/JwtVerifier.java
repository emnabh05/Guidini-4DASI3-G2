package com.guideme.gateway.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.util.Set;
import javax.crypto.SecretKey;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Verifie les jetons emis par MS1 (meme secret, meme bibliotheque jjwt) :
 * signature HMAC, expiration obligatoire, claims `id` et `role` coherents.
 * Aucun jeton ni secret n'est jamais journalise.
 */
@org.springframework.boot.autoconfigure.condition.ConditionalOnProperty(name = "guidini.legacy-jwt.enabled", havingValue = "true")
@Component
public class JwtVerifier {

    /** Roles connus de MS1 (enum Role). */
    static final Set<String> ROLES = Set.of("TOURISTE", "PRESTATAIRE", "GUIDE", "CHAUFFEUR", "ADMIN");

    private final SecretKey key;

    public JwtVerifier(@Value("${jwt.secret}") String secret) {
        this.key = Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
    }

    /** Identite validee d'un utilisateur connecte. */
    public record Identite(long id, String role) {}

    /** @throws JwtException si le jeton est invalide, expire ou incoherent */
    public Identite verifier(String jeton) {
        Claims claims = Jwts.parser().verifyWith(key).build().parseSignedClaims(jeton).getPayload();
        if (claims.getExpiration() == null) {
            throw new JwtException("expiration absente");
        }
        String role = claims.get("role", String.class);
        if (role == null || !ROLES.contains(role)) {
            throw new JwtException("role inconnu");
        }
        long id;
        try {
            id = new BigDecimal(String.valueOf(claims.get("id"))).longValueExact();
        } catch (NumberFormatException | ArithmeticException ex) {
            throw new JwtException("identifiant invalide");
        }
        if (id <= 0) {
            throw new JwtException("identifiant invalide");
        }
        return new Identite(id, role);
    }
}
