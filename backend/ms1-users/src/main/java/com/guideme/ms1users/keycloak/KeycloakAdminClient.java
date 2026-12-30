package com.guideme.ms1users.keycloak;

import com.guideme.ms1users.entity.Role;
import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;

/**
 * Client de l'API d'administration Keycloak, authentifie par Client Credentials (client guidini-ms1-admin).
 * Permissions minimales du compte de service : manage-users, view-users, query-users, view-realm.
 * Le secret vient de l'environnement ; ni secret, ni mot de passe, ni jeton ne sont journalises.
 */
@Component
public class KeycloakAdminClient {

    private static final Logger LOG = LoggerFactory.getLogger(KeycloakAdminClient.class);
    private static final ParameterizedTypeReference<Map<String, Object>> MAP = new ParameterizedTypeReference<>() {};
    private static final ParameterizedTypeReference<List<Map<String, Object>>> LISTE = new ParameterizedTypeReference<>() {};
    private static final Set<String> ROLES_METIER = Set.of("TOURISTE", "PRESTATAIRE", "GUIDE", "CHAUFFEUR", "ADMIN");

    /** Donnees d'un compte a creer. {@code motDePasse} peut etre null (l'utilisateur ne pourra pas se connecter). */
    public record Compte(String email, String prenom, String nom, Role role, Long guidiniId, boolean actif,
                         String motDePasse, boolean motDePasseTemporaire) {}

    private final RestClient http;
    private final String base;
    private final String realm;
    private final String clientId;
    private final String secret;
    private volatile String jeton;
    private volatile Instant expiration = Instant.EPOCH;

    public KeycloakAdminClient(@Value("${guidini.keycloak.base-url}") String base,
                               @Value("${guidini.keycloak.realm}") String realm,
                               @Value("${guidini.keycloak.admin-client-id}") String clientId,
                               @Value("${guidini.keycloak.admin-client-secret:}") String secret) {
        this.base = base;
        this.realm = realm;
        this.clientId = clientId;
        this.secret = secret;
        JdkClientHttpRequestFactory fabrique = new JdkClientHttpRequestFactory(
                HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build());
        fabrique.setReadTimeout(Duration.ofSeconds(8));
        this.http = RestClient.builder().requestFactory(fabrique).build();
    }

    // ---------- Operations ----------

    /** Cree le compte (attribut guidini_id, role realm, etat actif) et renvoie son identifiant Keycloak (claim sub). */
    public String creer(Compte c) {
        Map<String, Object> corps = new LinkedHashMap<>();
        corps.put("username", c.email());
        corps.put("email", c.email());
        corps.put("firstName", c.prenom());
        corps.put("lastName", c.nom());
        corps.put("enabled", c.actif());
        corps.put("emailVerified", true);
        corps.put("attributes", Map.of("guidini_id", List.of(String.valueOf(c.guidiniId()))));
        if (c.motDePasse() != null) {
            corps.put("credentials", List.of(Map.of("type", "password", "value", c.motDePasse(),
                    "temporary", c.motDePasseTemporaire())));
        }
        var reponse = http.post().uri(admin("/users")).headers(this::auth).contentType(MediaType.APPLICATION_JSON)
                .body(corps).exchange((req, res) -> new Reponse(res.getStatusCode(),
                        res.getHeaders().getLocation() == null ? null : res.getHeaders().getLocation().getPath(),
                        res.getBody().readAllBytes().length > 0 ? "corps" : null));
        verifier(reponse.statut(), "creation du compte");
        String id = reponse.localisation().substring(reponse.localisation().lastIndexOf('/') + 1);
        try {
            affecterRole(id, c.role());
        } catch (RuntimeException ex) {
            supprimerSilencieux(id); // compensation : pas de compte Keycloak sans role
            throw ex;
        }
        return id;
    }

    public Optional<String> trouverParEmail(String email) {
        List<Map<String, Object>> liste = lire(http.get().uri(admin("/users?exact=true&username={u}"), email), LISTE);
        return liste == null || liste.isEmpty() ? Optional.empty() : Optional.of((String) liste.get(0).get("id"));
    }

    /** Active ou desactive le compte ; une desactivation ferme aussi ses sessions (plus de renouvellement possible). */
    public void definirActif(String id, boolean actif) {
        Map<String, Object> user = utilisateur(id);
        user.put("enabled", actif);
        envoyerPut(id, user);
        if (!actif) {
            fermerSessions(id);
        }
    }

    public void fermerSessions(String id) {
        appeler(http.post().uri(admin("/users/{id}/logout"), id), "fermeture des sessions");
    }

    public void mettreAJourProfil(String id, String email, String prenom, String nom, Long guidiniId) {
        Map<String, Object> user = utilisateur(id);
        user.put("username", email);
        user.put("email", email);
        user.put("firstName", prenom);
        user.put("lastName", nom);
        user.put("attributes", Map.of("guidini_id", List.of(String.valueOf(guidiniId))));
        envoyerPut(id, user);
    }

    /** Relie un compte deja present dans Keycloak (cree par Google) a son compte Guidini. */
    public void rattacher(String id, Long guidiniId, Role role) {
        Map<String, Object> user = utilisateur(id);
        user.put("attributes", Map.of("guidini_id", List.of(String.valueOf(guidiniId))));
        envoyerPut(id, user);
        changerRole(id, role);
    }

    public void changerRole(String id, Role nouveau) {
        List<Map<String, Object>> actuels = lire(http.get().uri(admin("/users/{id}/role-mappings/realm"), id), LISTE);
        List<Map<String, Object>> aRetirer = new ArrayList<>();
        if (actuels != null) {
            for (Map<String, Object> r : actuels) {
                if (ROLES_METIER.contains((String) r.get("name"))) aRetirer.add(r);
            }
        }
        if (!aRetirer.isEmpty()) {
            appeler(http.method(org.springframework.http.HttpMethod.DELETE).uri(admin("/users/{id}/role-mappings/realm"), id)
                    .contentType(MediaType.APPLICATION_JSON).body(aRetirer), "retrait des roles");
        }
        affecterRole(id, nouveau);
    }

    public void reinitialiserMotDePasse(String id, String motDePasse, boolean temporaire) {
        appeler(http.put().uri(admin("/users/{id}/reset-password"), id).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("type", "password", "value", motDePasse, "temporary", temporaire)),
                "reinitialisation du mot de passe");
    }

    public void supprimer(String id) {
        var statut = http.delete().uri(admin("/users/{id}"), id).headers(this::auth)
                .exchange((req, res) -> res.getStatusCode());
        if (statut.value() != 404) verifier(statut, "suppression du compte");
    }

    public void supprimerSilencieux(String id) {
        try {
            supprimer(id);
        } catch (RuntimeException ex) {
            LOG.error("Compensation Keycloak impossible : compte {} a supprimer manuellement ({})", id, ex.getMessage());
        }
    }

    // ---------- Details ----------

    private void affecterRole(String id, Role role) {
        Map<String, Object> representation = lire(http.get().uri(admin("/roles/{r}"), role.name()), MAP);
        appeler(http.post().uri(admin("/users/{id}/role-mappings/realm"), id).contentType(MediaType.APPLICATION_JSON)
                .body(List.of(representation)), "affectation du role");
    }

    private Map<String, Object> utilisateur(String id) {
        Map<String, Object> user = lire(http.get().uri(admin("/users/{id}"), id), MAP);
        if (user == null) throw new KeycloakException(KeycloakException.Type.INDISPONIBLE, "Compte Keycloak introuvable.");
        return new LinkedHashMap<>(user);
    }

    private void envoyerPut(String id, Map<String, Object> user) {
        var statut = http.put().uri(admin("/users/{id}"), id).headers(this::auth).contentType(MediaType.APPLICATION_JSON)
                .body(user).exchange((req, res) -> res.getStatusCode());
        verifier(statut, "mise a jour du compte");
    }

    private <T> T lire(RestClient.RequestHeadersSpec<?> requete, ParameterizedTypeReference<T> type) {
        try {
            return requete.headers(this::auth).retrieve().body(type);
        } catch (KeycloakException ex) {
            throw ex;
        } catch (RuntimeException ex) {
            throw new KeycloakException(KeycloakException.Type.INDISPONIBLE, "Keycloak indisponible.", ex);
        }
    }

    private void appeler(RestClient.RequestHeadersSpec<?> requete, String action) {
        var statut = requete.headers(this::auth).exchange((req, res) -> res.getStatusCode());
        verifier(statut, action);
    }

    private void verifier(HttpStatusCode statut, String action) {
        if (statut.is2xxSuccessful()) return;
        if (statut.value() == 409) {
            throw new KeycloakException(KeycloakException.Type.CONFLIT, "Compte deja existant (" + action + ").");
        }
        if (statut.value() == 400) {
            throw new KeycloakException(KeycloakException.Type.REFUSE,
                    "Donnees refusees par Keycloak (" + action + ") : verifiez le mot de passe (8 caracteres minimum).");
        }
        throw new KeycloakException(KeycloakException.Type.INDISPONIBLE,
                "Echec Keycloak (" + action + ", HTTP " + statut.value() + ").");
    }

    private String admin(String chemin) {
        return base + "/admin/realms/" + realm + chemin;
    }

    private void auth(org.springframework.http.HttpHeaders h) {
        h.setBearerAuth(jetonAdmin());
    }

    private synchronized String jetonAdmin() {
        if (secret == null || secret.isBlank()) {
            throw new KeycloakException(KeycloakException.Type.INDISPONIBLE,
                    "Keycloak n'est pas configure (KEYCLOAK_ADMIN_CLIENT_SECRET manquant).");
        }
        if (jeton != null && Instant.now().isBefore(expiration.minusSeconds(30))) {
            return jeton;
        }
        var formulaire = new LinkedMultiValueMap<String, String>();
        formulaire.add("grant_type", "client_credentials");
        formulaire.add("client_id", clientId);
        formulaire.add("client_secret", secret);
        try {
            Map<String, Object> r = http.post().uri(base + "/realms/" + realm + "/protocol/openid-connect/token")
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(formulaire).retrieve().body(MAP);
            jeton = (String) r.get("access_token");
            expiration = Instant.now().plusSeconds(((Number) r.get("expires_in")).longValue());
            return jeton;
        } catch (RuntimeException ex) {
            throw new KeycloakException(KeycloakException.Type.INDISPONIBLE,
                    "Authentification aupres de Keycloak impossible.", ex);
        }
    }

    private record Reponse(HttpStatusCode statut, String localisation, String corps) {}
}
