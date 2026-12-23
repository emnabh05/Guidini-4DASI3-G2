package com.guideme.gateway;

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

/** Jetons imitant ceux de Keycloak, signes avec une paire de cles de test. */
final class JetonsKeycloak {

    static final String ISSUER = "http://localhost:8180/realms/Guidini";
    final RSAPublicKey publique;
    final RSAPrivateKey privee;

    JetonsKeycloak() {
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

    String jeton(String sub, Long guidiniId, List<String> roles) {
        return jeton(sub, guidiniId, roles, ISSUER, List.of("guidini-api"), Instant.now().plusSeconds(600), privee);
    }

    String jeton(String sub, Long guidiniId, List<String> roles, String issuer, List<String> aud, Instant exp,
                 RSAPrivateKey cle) {
        try {
            JWTClaimsSet.Builder c = new JWTClaimsSet.Builder().subject(sub).issuer(issuer).audience(aud)
                    .issueTime(Date.from(Instant.now().minusSeconds(5))).expirationTime(Date.from(exp))
                    .claim("realm_access", Map.of("roles", roles));
            if (guidiniId != null) c.claim("guidini_id", guidiniId);
            SignedJWT jwt = new SignedJWT(new JWSHeader(JWSAlgorithm.RS256), c.build());
            jwt.sign(new RSASSASigner(cle));
            return jwt.serialize();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }
}
