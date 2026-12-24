package com.guideme.ms1users.security;

import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.interfaces.RSAPrivateKey;
import java.security.interfaces.RSAPublicKey;
import java.time.Instant;
import java.util.Date;
import java.util.List;
import java.util.Map;

/** Fabrique de jetons imitant ceux de Keycloak, signes avec une paire de cles de test. */
public final class JetonsKeycloak {

    public static final String ISSUER = "http://localhost:8180/realms/Guidini";
    public static final String AUDIENCE = "guidini-api";
    public final RSAPublicKey publique;
    private final RSAPrivateKey privee;

    public JetonsKeycloak() {
        try {
            KeyPairGenerator g = KeyPairGenerator.getInstance("RSA");
            g.initialize(2048);
            KeyPair p = g.generateKeyPair();
            publique = (RSAPublicKey) p.getPublic();
            privee = (RSAPrivateKey) p.getPrivate();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    public String jeton(String sub, Long guidiniId, List<String> roles) {
        return jeton(sub, guidiniId, roles, ISSUER, List.of(AUDIENCE), Instant.now().plusSeconds(600), privee);
    }

    public String jeton(String sub, Long guidiniId, List<String> roles, String issuer, List<String> audience,
                        Instant expiration, RSAPrivateKey cle) {
        try {
            JWTClaimsSet.Builder c = new JWTClaimsSet.Builder().subject(sub).issuer(issuer).audience(audience)
                    .issueTime(Date.from(Instant.now().minusSeconds(5))).expirationTime(Date.from(expiration))
                    .claim("realm_access", Map.of("roles", roles));
            if (guidiniId != null) c.claim("guidini_id", guidiniId);
            SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), c.build());
            jwt.sign(new RSASSASigner(cle));
            return jwt.serialize();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    /** Jeton signe par une AUTRE cle (signature invalide pour le decodeur de test). */
    public static String signeParUneAutreCle(String sub, Long guidiniId) {
        JetonsKeycloak autre = new JetonsKeycloak();
        return autre.jeton(sub, guidiniId, List.of("ADMIN"));
    }

    public RSAPrivateKey privee() {
        return privee;
    }
}
