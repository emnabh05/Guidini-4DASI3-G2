package com.guidini.ms2.agenda;

import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;

/** Appels REST à Google Calendar, authentifiés par un compte de service (sans bibliothèque Google). */
public class ClientGoogleAgenda {

    private static final String PORTEE = "https://www.googleapis.com/auth/calendar.events";

    private final JsonMapper json = JsonMapper.builder().build();
    private final RestClient http;
    private final String url;
    private final Path fichierCle;

    private String jeton;
    private Instant expiration = Instant.EPOCH;

    public ClientGoogleAgenda(String urlApi, String idAgenda, Path fichierCle) {
        this.url = urlApi + "/calendars/" + java.net.URLEncoder.encode(idAgenda, StandardCharsets.UTF_8) + "/events";
        this.fichierCle = fichierCle;
        var fabrique = new JdkClientHttpRequestFactory(HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build());
        fabrique.setReadTimeout(Duration.ofSeconds(10));
        this.http = RestClient.builder().requestFactory(fabrique).build();
    }

    /** Événements créés par Guidini à partir de {@code depuis} ; les autres événements de l'agenda sont ignorés. */
    public List<JsonNode> lister(Instant depuis) {
        List<JsonNode> evenements = new ArrayList<>();
        String page = null;
        do {
            // Seuls les paramètres sont encodés ici : l'ID de l'agenda dans l'URL l'est déjà.
            var parametres = UriComponentsBuilder.newInstance()
                    .queryParam("privateExtendedProperty", "source=guidini")
                    .queryParam("timeMin", depuis.toString())
                    .queryParam("singleEvents", true)
                    .queryParam("maxResults", 2500);
            if (page != null) {
                parametres.queryParam("pageToken", page);
            }
            JsonNode reponse = json.readTree(http.get().uri(URI.create(url + parametres.encode().build().toUriString()))
                    .header("Authorization", "Bearer " + jeton()).retrieve().body(String.class));
            reponse.path("items").forEach(evenements::add);
            page = reponse.has("nextPageToken") ? reponse.get("nextPageToken").asString() : null;
        } while (page != null);
        return evenements;
    }

    public void creer(Map<String, Object> evenement) {
        http.post().uri(URI.create(url)).header("Authorization", "Bearer " + jeton())
                .contentType(MediaType.APPLICATION_JSON).body(json.writeValueAsString(evenement)).retrieve().toBodilessEntity();
    }

    public void remplacer(String id, Map<String, Object> evenement) {
        http.put().uri(URI.create(url + "/" + id)).header("Authorization", "Bearer " + jeton())
                .contentType(MediaType.APPLICATION_JSON).body(json.writeValueAsString(evenement)).retrieve().toBodilessEntity();
    }

    public void supprimer(String id) {
        http.delete().uri(URI.create(url + "/" + id)).header("Authorization", "Bearer " + jeton())
                .retrieve().toBodilessEntity();
    }

    private synchronized String jeton() {
        if (Instant.now().isBefore(expiration)) {
            return jeton;
        }
        try {
            JsonNode cle = json.readTree(Files.readString(fichierCle));
            String adresseJeton = cle.path("token_uri").asString();
            long maintenant = Instant.now().getEpochSecond();
            String contenu = base64(json.writeValueAsString(Map.of("alg", "RS256", "typ", "JWT"))) + "."
                    + base64(json.writeValueAsString(Map.of("iss", cle.path("client_email").asString(), "scope", PORTEE,
                    "aud", adresseJeton, "iat", maintenant, "exp", maintenant + 3600)));
            Signature signature = Signature.getInstance("SHA256withRSA");
            signature.initSign(clePrivee(cle.path("private_key").asString()));
            signature.update(contenu.getBytes(StandardCharsets.UTF_8));

            var formulaire = new LinkedMultiValueMap<String, String>();
            formulaire.add("grant_type", "urn:ietf:params:oauth:grant-type:jwt-bearer");
            formulaire.add("assertion", contenu + "." + Base64.getUrlEncoder().withoutPadding().encodeToString(signature.sign()));
            JsonNode reponse = json.readTree(http.post().uri(URI.create(adresseJeton))
                    .contentType(MediaType.APPLICATION_FORM_URLENCODED).body(formulaire).retrieve().body(String.class));
            jeton = reponse.path("access_token").asString();
            expiration = Instant.now().plusSeconds(reponse.path("expires_in").asLong(3600) - 60);
            return jeton;
        } catch (IOException | GeneralSecurityException e) {
            throw new IllegalStateException("Clé du compte de service Google illisible : " + fichierCle, e);
        }
    }

    private static PrivateKey clePrivee(String pem) throws GeneralSecurityException {
        String contenu = pem.replaceAll("-----[A-Z ]+-----", "").replaceAll("\\s", "");
        return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(contenu)));
    }

    private static String base64(String texte) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(texte.getBytes(StandardCharsets.UTF_8));
    }
}
