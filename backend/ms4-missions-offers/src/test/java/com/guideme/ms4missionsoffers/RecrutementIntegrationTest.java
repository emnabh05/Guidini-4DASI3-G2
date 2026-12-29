package com.guideme.ms4missionsoffers;

import com.guideme.ms4missionsoffers.repository.OffrePrestationRepository;

import com.jayway.jsonpath.JsonPath;
import com.guideme.ms4missionsoffers.client.Ms1ProfessionnelsClient;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Date;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import com.guideme.ms4missionsoffers.messaging.MissionOutboxRepository;
import com.guideme.ms4missionsoffers.messaging.MissionEventType;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.when;
import static org.mockito.ArgumentMatchers.anyLong;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "spring.datasource.url=jdbc:h2:mem:ms4-integration",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "eureka.client.enabled=false",
        "ms4.expiration.interval-ms=3600000",
        "ms4.kafka.publication.enabled=false"
})
@org.springframework.context.annotation.Import(RecrutementIntegrationTest.CleTest.class)
class RecrutementIntegrationTest {
    static final java.security.KeyPair CLES = genererCles();

    static java.security.KeyPair genererCles() {
        try {
            var g = java.security.KeyPairGenerator.getInstance("RSA");
            g.initialize(2048);
            return g.generateKeyPair();
        } catch (java.security.GeneralSecurityException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Decodeur de test : meme validation (RS256, issuer, audience) mais avec une cle locale a la place du JWKS Keycloak. */
    @org.springframework.boot.test.context.TestConfiguration
    static class CleTest {
        @org.springframework.context.annotation.Bean
        @org.springframework.context.annotation.Primary
        java.time.Clock tempsTest() {
            return org.mockito.Mockito.mock(java.time.Clock.class);
        }

        @org.springframework.context.annotation.Bean
        @org.springframework.context.annotation.Primary
        org.springframework.security.oauth2.jwt.JwtDecoder jwtDecoderDeTest() {
            var d = org.springframework.security.oauth2.jwt.NimbusJwtDecoder
                    .withPublicKey((java.security.interfaces.RSAPublicKey) CLES.getPublic()).build();
            d.setJwtValidator(com.guideme.ms4missionsoffers.config.KeycloakSecurity.validateurs(
                    "http://localhost:8180/realms/Guidini", "guidini-api"));
            return d;
        }
    }

    static String jeton(long id, String role) {
        try {
            var claims = new com.nimbusds.jwt.JWTClaimsSet.Builder().issuer("http://localhost:8180/realms/Guidini")
                    .subject("kc-" + id).audience("guidini-api").claim("guidini_id", id)
                    .claim("realm_access", java.util.Map.of("roles", java.util.List.of(role)))
                    .expirationTime(Date.from(Instant.now().plusSeconds(60))).build();
            var jwt = new com.nimbusds.jwt.SignedJWT(new com.nimbusds.jose.JWSHeader(com.nimbusds.jose.JWSAlgorithm.RS256), claims);
            jwt.sign(new com.nimbusds.jose.crypto.RSASSASigner(CLES.getPrivate()));
            return jwt.serialize();
        } catch (com.nimbusds.jose.JOSEException e) {
            throw new IllegalStateException(e);
        }
    }

    @LocalServerPort
    private int port;

    @Autowired
    private MissionOutboxRepository outbox;

    @Autowired
    private OffrePrestationRepository offres;

    @MockitoBean
    private Ms1ProfessionnelsClient professionnels;

    private final HttpClient client = HttpClient.newHttpClient();

    @Autowired java.time.Clock temps;
    @Autowired com.guideme.ms4missionsoffers.service.EcheancesInvitations echeances;
    @Autowired org.springframework.jdbc.core.JdbcTemplate sql;
    private static final java.time.Instant DEBUT = java.time.Instant.parse("2026-11-30T08:00:00Z");

    @BeforeEach
    void comptesProfessionnels() {
        when(temps.instant()).thenReturn(DEBUT);
        offres.deleteAll();
        when(professionnels.moi()).thenAnswer(i -> new com.guideme.ms4missionsoffers.config.ComptesActifsFilter.Compte(
                com.guideme.ms4missionsoffers.config.KeycloakSecurity.idMetier(), "PRESTATAIRE", "ACTIF"));
        when(professionnels.consulterCompte(anyLong())).thenReturn(new Ms1ProfessionnelsClient.Compte("GUIDE", "ACTIF"));
    }

    @Test
    void accesSansJetonOuAvecJetonInvalideRefuse() throws Exception {
        HttpRequest sans = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/missions")).GET().build();
        assertThat(client.send(sans, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(401);
        // Modifier systématiquement un octet de signature pour éviter un test aléatoire.
        String valide = jeton(1, "PRESTATAIRE");
        int debutSignature = valide.lastIndexOf('.') + 1;
        String invalide = valide.substring(0, debutSignature) + (valide.charAt(debutSignature) == 'A' ? 'B' : 'A')
                + valide.substring(debutSignature + 1);
        HttpRequest forge = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/missions"))
                .header("Authorization", "Bearer " + invalide).GET().build();
        assertThat(client.send(forge, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(401);
        HttpRequest enTetes = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/missions"))
                .header("X-User-Id", "1").header("X-User-Role", "ADMIN").GET().build();
        assertThat(client.send(enTetes, HttpResponse.BodyHandlers.ofString()).statusCode()).isEqualTo(401);
    }

    @Test
    void publieUneMissionEtRetientUnProfessionnelCompatible() throws Exception {
        int mission = creerMission();
        verifier(appeler("POST", "/missions/" + mission + "/publier", null), 200, "$.statut", "OUVERTE");

        publierOffre(21, "GUIDE", "2026-12-10");
        publierOffre(22, "CHAUFFEUR", "2026-12-10");
        publierOffre(23, "GUIDE", "2026-12-01");
        publierOffre(24, "GUIDE", "2026-12-10");
        when(professionnels.consulterCompte(24L)).thenReturn(new Ms1ProfessionnelsClient.Compte("GUIDE", "SUSPENDU"));

        String recherche = "/invitations/automatiques?missionId=" + mission;
        String invitations = corps(appeler("POST", recherche, null), 201);
        List<Integer> professionnels = JsonPath.read(invitations, "$[*].prestataireId");
        assertThat(professionnels).containsExactly(21);
        int invitation = JsonPath.read(invitations, "$[0].id");
        assertThat(outbox.existsByInvitationIdAndEventType((long) invitation, MissionEventType.INVITATION_SENT)).isTrue();
        assertThat(corps(appeler("POST", recherche, null), 201)).isEqualTo("[]");

        String boite = corps(appeler("GET", "/invitations/notifications?professionnelId=21", null, 21, "GUIDE"), 200);
        corps(appeler("GET", "/invitations/notifications?professionnelId=21", null, 23, "GUIDE"), 403);
        assertThat(JsonPath.parse(boite).read("$[0].notifieeLe", String.class)).isNotBlank();

        String route = "/invitations/" + invitation;
        corps(appeler("POST", route + "/selection", null), 409);
        String acceptation = corps(appeler("POST", route + "/reponse", """
                {"statut":"ACCEPTEE","tarifPropose":145}
                """, 21, "GUIDE"), 200);
        Number tarif = JsonPath.read(acceptation, "$.tarifPropose");
        assertThat(tarif.doubleValue()).isEqualTo(145.0);
        verifier(appeler("POST", route + "/selection", null), 200, "$.statut", "RETENUE");
        assertThat(outbox.existsByInvitationIdAndEventType((long) invitation, MissionEventType.INVITATION_ACCEPTED)).isTrue();
        assertThat(outbox.existsByInvitationIdAndEventType((long) invitation, MissionEventType.PROFESSIONAL_SELECTED)).isTrue();
        verifier(appeler("GET", "/missions/" + mission, null), 200, "$.statut", "ATTRIBUEE");
        verifier(appeler("POST", "/missions/" + mission + "/terminer", null), 200, "$.statut", "TERMINEE");
    }

    @Test
    void attribueUneMissionMixteQuandLesDeuxQuotasSontRemplis() throws Exception {
        int mission = JsonPath.read(corps(appeler("POST", "/missions", """
                {"titre":"Circuit","description":"Transport et visite","lieu":"Carthage",
                 "dateDebut":"2026-12-01","dateFin":"2026-12-02","langue":"fr",
                 "nombreGuides":1,"nombreChauffeurs":1}
                """), 201), "$.id");
        verifier(appeler("POST", "/missions/" + mission + "/publier", null), 200, "$.nombreProfessionnels", 2);
        when(professionnels.consulterCompte(73L)).thenReturn(new Ms1ProfessionnelsClient.Compte("CHAUFFEUR", "ACTIF"));
        String route = "/invitations?missionId=" + mission;
        int guide = JsonPath.read(corps(appeler("POST", route, "{\"prestataireId\":71}"), 201), "$.id");
        int autreGuide = JsonPath.read(corps(appeler("POST", route, "{\"prestataireId\":72}"), 201), "$.id");
        publierOffre(73, "CHAUFFEUR", "2026-12-10");
        int chauffeur = JsonPath.read(corps(appeler("POST", "/invitations/automatiques?missionId=" + mission, null), 201), "$[0].id");
        String accepte = "{\"statut\":\"ACCEPTEE\",\"tarifPropose\":145}";
        corps(appeler("POST", "/invitations/" + guide + "/reponse", accepte, 71, "GUIDE"), 200);
        corps(appeler("POST", "/invitations/" + autreGuide + "/reponse", accepte, 72, "GUIDE"), 200);
        corps(appeler("POST", "/invitations/" + chauffeur + "/reponse", accepte, 73, "CHAUFFEUR"), 200);
        verifier(appeler("POST", "/invitations/" + guide + "/selection", null), 200, "$.mission.statut", "OUVERTE");
        corps(appeler("POST", "/invitations/" + autreGuide + "/selection", null), 409);
        verifier(appeler("POST", "/invitations/" + chauffeur + "/selection", null), 200, "$.mission.statut", "ATTRIBUEE");
    }

    @Test
    void inviteDepuisUneOffreEtBloqueLaSelectionAuDelaDesPlaces() throws Exception {
        int mission = creerMission();
        verifier(appeler("PUT", "/missions/" + mission, """
                {"titre":"Visite modifiée","description":"Un groupe","lieu":"Carthage",
                 "dateDebut":"2026-12-01","dateFin":"2026-12-02","langue":"fr",
                 "typePrestation":"GUIDE","nombreProfessionnels":1}
                """), 200, "$.titre", "Visite modifiée");
        corps(appeler("POST", "/missions/" + mission + "/publier", null), 200);

        int offre = publierOffre(61, "GUIDE", "2026-12-10");
        int offreIncompatible = publierOffre(62, "GUIDE", "2026-12-01");
        String route = "/invitations/depuis-offre?missionId=" + mission + "&offreId=";
        corps(appeler("POST", route + offre, null, 9, "PRESTATAIRE"), 403);
        corps(appeler("POST", route + offreIncompatible, null), 409);
        int invitation = JsonPath.read(corps(appeler("POST", route + offre, null), 201), "$.id");
        corps(appeler("POST", route + offre, null), 409);
        assertThat(outbox.existsByInvitationIdAndEventType((long) invitation, MissionEventType.INVITATION_SENT)).isTrue();

        int autre = JsonPath.read(corps(appeler("POST", "/invitations?missionId=" + mission,
                "{\"prestataireId\":62}"), 201), "$.id");
        corps(appeler("POST", "/invitations/" + autre + "/reponse",
                "{\"statut\":\"ACCEPTEE\",\"tarifPropose\":180}", 62, "GUIDE"), 200);
        String accord = "{\"action\":\"ACCEPTER\",\"revision\":1}";
        String chemin = "/invitations/" + invitation;
        String retenue = corps(appeler("POST", chemin + "/negociation", accord, 61, "GUIDE"), 200);
        assertThat(retenue).contains("DEPUIS_OFFRE", "RETENUE", "ATTRIBUEE");
        assertThat(JsonPath.parse(retenue).read("$.tarifFinal", Number.class).intValue()).isEqualTo(120);
        assertThat(JsonPath.parse(retenue).read("$.offreId", Integer.class)).isEqualTo(offre);
        assertThat(outbox.existsByInvitationIdAndEventType((long) invitation, MissionEventType.MISSION_CONFIRMED)).isTrue();
        assertThat(outbox.existsByInvitationIdAndEventType((long) invitation, MissionEventType.PROFESSIONAL_SELECTED)).isTrue();
        verifier(appeler("GET", "/invitations/" + autre, null), 200, "$.statut", "NON_RETENUE");
        corps(appeler("POST", chemin + "/negociation", accord, 61, "GUIDE"), 409);
        corps(appeler("POST", "/invitations/" + autre + "/selection", null), 409);
        echeances.rappelerMissions();
        echeances.rappelerMissions();
        assertThat(outbox.existsByInvitationIdAndEventType((long) invitation, MissionEventType.MISSION_REMINDER)).isTrue();
        corps(appeler("POST", "/missions/" + mission + "/annuler", null), 200);
        String annulee = corps(appeler("GET", chemin, null, 61, "GUIDE"), 200);
        assertThat(annulee).contains("ANNULEE");
        assertThat(JsonPath.parse(annulee).read("$.retenueLe", String.class)).isNotNull();
    }

    @Test
    void contrePropositionDepuisOffreConfirmeeParAgence() throws Exception {
        int m = creerMission();
        corps(appeler("POST", "/missions/" + m + "/publier", null), 200);
        int offre = publierOffre(861, "GUIDE", "2026-12-10");
        String route = "/invitations/depuis-offre?missionId=" + m + "&offreId=" + offre;
        corps(appeler("POST", route + "&tarif=-4", null), 400);
        String retour = corps(appeler("POST", route + "&tarif=140", null), 201);
        int id = JsonPath.read(retour, "$.id");
        assertThat(JsonPath.parse(retour).read("$.tarifInitial", Number.class).intValue()).isEqualTo(140);
        String chemin = "/invitations/" + id + "/negociation";
        verifier(appeler("POST", chemin, "{\"action\":\"PROPOSER\",\"revision\":1,\"montant\":155}",861,"GUIDE"),
                200, "$.statut", "EN_NEGOCIATION");
        String reponse = corps(appeler("POST", chemin, "{\"action\":\"ACCEPTER\",\"revision\":2}"), 200);
        assertThat(reponse).contains("RETENUE","ATTRIBUEE");
        assertThat(JsonPath.parse(reponse).read("$.tarifFinal", Number.class).intValue()).isEqualTo(155);
        assertThat(corps(appeler("GET", "/missions/planning/occupes?debut=2026-12-01&fin=2026-12-02", null),200)).contains("861");
    }

    @Test
    void refuseUneInvitationEtAnnuleLaMission() throws Exception {
        int mission = creerMission();
        String creation = "/invitations?missionId=" + mission;
        String destinataire = """
                {"prestataireId":42}
                """;
        corps(appeler("POST", creation, destinataire), 409);
        corps(appeler("POST", "/missions/" + mission + "/publier", null), 200);

        int invitation = JsonPath.read(corps(appeler("POST", creation, destinataire), 201), "$.id");
        assertThat(outbox.existsByInvitationIdAndEventType((long) invitation, MissionEventType.INVITATION_SENT)).isTrue();
        corps(appeler("POST", creation, destinataire), 409);
        String reponse = "/invitations/" + invitation + "/reponse";
        corps(appeler("POST", reponse, """
                {"statut":"ACCEPTEE","tarifPropose":-1}
                """, 42, "GUIDE"), 400);
        verifier(appeler("POST", reponse, """
                {"statut":"REFUSEE"}
                """, 42, "GUIDE"), 200, "$.statut", "REFUSEE");
        assertThat(outbox.existsByInvitationIdAndEventType((long) invitation, MissionEventType.INVITATION_REFUSED)).isTrue();
        corps(appeler("POST", "/invitations/" + invitation + "/selection", null), 409);
        verifier(appeler("POST", "/missions/" + mission + "/annuler", null), 200, "$.statut", "ANNULEE");
        corps(appeler("POST", creation, """
                {"prestataireId":43}
                """), 409);
    }

    @Test
    void notifieLaNonSelectionPuisLAnnulationSeulementAuxProfessionnelsConcernes() throws Exception {
        int mission = creerMission();
        corps(appeler("POST", "/missions/" + mission + "/publier", null), 200);
        String creation = "/invitations?missionId=" + mission;
        int retenue = JsonPath.read(corps(appeler("POST", creation, "{\"prestataireId\":51}"), 201), "$.id");
        int nonRetenue = JsonPath.read(corps(appeler("POST", creation, "{\"prestataireId\":52}"), 201), "$.id");

        corps(appeler("POST", "/invitations/" + retenue + "/reponse",
                "{\"statut\":\"ACCEPTEE\",\"tarifPropose\":145}", 51, "GUIDE"), 200);
        corps(appeler("POST", "/invitations/" + retenue + "/selection", null), 200);
        assertThat(outbox.existsByInvitationIdAndEventType((long) nonRetenue,
                MissionEventType.PROFESSIONAL_NOT_SELECTED)).isTrue();

        corps(appeler("POST", "/missions/" + mission + "/annuler", null), 200);
        assertThat(outbox.existsByInvitationIdAndEventType((long) retenue, MissionEventType.MISSION_CANCELLED)).isTrue();
        assertThat(outbox.existsByInvitationIdAndEventType((long) nonRetenue, MissionEventType.MISSION_CANCELLED)).isFalse();
    }

    @Test
    void protegeLaProprieteEtRefuseLesDestinatairesIncompatibles() throws Exception {
        int mission = creerMission();
        corps(appeler("POST", "/missions/" + mission + "/publier", null, 9, "PRESTATAIRE"), 403);
        corps(appeler("GET", "/missions/" + mission, null, 21, "GUIDE"), 403);
        corps(appeler("POST", "/missions/" + mission + "/publier", null), 200);
        when(professionnels.consulterCompte(909L)).thenReturn(new Ms1ProfessionnelsClient.Compte("ADMIN", "ACTIF"));
        corps(appeler("POST", "/invitations?missionId=" + mission, "{\"prestataireId\":909}"), 400);

        String saisie = """
                {"titre":"Visite","description":"Un groupe",
                 "lieu":"Carthage","dateDebut":"2026-12-01","dateFin":"2026-12-02",
                 "langue":"fr","typePrestation":"GUIDE","nombreProfessionnels":1}
                """;
        corps(appeler("POST", "/missions", saisie, 21, "GUIDE"), 403);
        var anonyme = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/missions")).build();
        assertThat(client.send(anonyme, HttpResponse.BodyHandlers.discarding()).statusCode()).isEqualTo(401);
    }

    @Test
    void documenteLesDtosDistinctsDesEntitesDansSwagger() throws Exception {
        var requete = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/v3/api-docs")).build();
        var json = JsonPath.parse(corps(client.send(requete, HttpResponse.BodyHandlers.ofString()), 200));
        assertThat(json.read("$.paths['/api/missions'].post.requestBody.content['application/json'].schema['$ref']", String.class))
                .isEqualTo("#/components/schemas/MissionDemande");
        assertThat(json.read("$.paths['/api/missions'].post.responses['201'].content.*.schema['$ref']", List.class))
                .contains("#/components/schemas/MissionReponse");
        assertThat(json.read("$.components.schemas.InvitationReponse.properties.mission['$ref']", String.class))
                .isEqualTo("#/components/schemas/MissionReponse");
        assertThat(json.read("$.components.schemas.MissionDemande.properties", java.util.Map.class))
                .doesNotContainKeys("id", "createurId", "statut");
    }

    @Test
    void rejetteUneMissionIncompleteEtSignaleUneMissionAbsente() throws Exception {
        corps(appeler("POST", "/missions", """
                {"titre":"Mission incomplète"}
                """), 400);
        corps(appeler("GET", "/missions/999999", null), 404);
    }

    @Test
    void negocieParToursEtConserveLePrixAccepte() throws Exception {
        int m = JsonPath.read(corps(appeler("POST", "/missions", """
                {"titre":"Circuit","description":"Groupe","lieu":"Tunis","dateDebut":"2028-01-12","dateFin":"2028-01-14",
                 "langue":"fr","nombreGuides":1,"nombreChauffeurs":1,"tarifGuide":150,"tarifChauffeur":210}
                """), 201), "$.id");
        corps(appeler("POST", "/missions/" + m + "/publier", null), 200);
        String creation = "/invitations?missionId=" + m;
        String guide = corps(appeler("POST", creation, """
                {"prestataireId":501}
                """), 201);
        int id = JsonPath.read(guide, "$.id");
        String route = "/invitations/" + id + "/negociation";
        String accord = """
                {"action":"ACCEPTER","revision":1}
                """;
        String proposition = """
                {"action":"PROPOSER","montant":180,"revision":1}
                """;
        corps(appeler("POST", route, proposition, 502, "GUIDE"), 403);
        corps(appeler("POST", route, proposition, 2, "PRESTATAIRE"), 403);
        corps(appeler("POST", route, proposition), 409);
        corps(appeler("POST", route, proposition.replace("180", "1.0001"), 501, "GUIDE"), 400);
        verifier(appeler("POST", route, proposition, 501, "GUIDE"), 200, "$.statut", "EN_NEGOCIATION");
        corps(appeler("POST", route, accord), 409);
        corps(appeler("POST", route, accord.replace("1", "2"), 501, "GUIDE"), 409);
        corps(appeler("POST", "/invitations/" + id + "/selection", null), 409);
        corps(appeler("POST", route, """
                {"action":"PROPOSER","montant":160,"revision":2}
                """), 200);
        corps(appeler("POST", route, """
                {"action":"PROPOSER","montant":170,"revision":3}
                """, 501, "GUIDE"), 200);
        verifier(appeler("POST", route, accord.replace("1", "4")), 200, "$.statut", "ACCEPTEE");
        assertThat(outbox.existsByInvitationIdAndEventType((long) id, MissionEventType.PRICE_ACCEPTED)).isTrue();
        var resultat = JsonPath.parse(corps(appeler("POST", "/invitations/" + id + "/selection", null), 200));
        assertThat(resultat.read("$.historique.length()", Integer.class)).isEqualTo(5);
        assertThat(resultat.read("$.tarifInitial", Double.class)).isEqualTo(150.0);
        assertThat(resultat.read("$.tarifFinal", Double.class)).isEqualTo(170.0);
        when(professionnels.consulterCompte(503L)).thenReturn(new Ms1ProfessionnelsClient.Compte("CHAUFFEUR", "ACTIF"));
        String chauffeur = corps(appeler("POST", creation, """
                {"prestataireId":503}
                """), 201);
        int autre = JsonPath.read(chauffeur, "$.id");
        String accepte = corps(appeler("POST", "/invitations/" + autre + "/negociation", accord, 503, "CHAUFFEUR"), 200);
        assertThat(JsonPath.parse(accepte).read("$.tarifFinal", Double.class)).isEqualTo(210.0);
        verifier(appeler("POST", "/invitations/" + autre + "/selection", null), 200, "$.mission.statut", "ATTRIBUEE");
    }

    @Test
    void sansBudgetRefusEtRetraitBloquentLaSelection() throws Exception {
        int m = creerMission();
        corps(appeler("POST", "/missions/" + m + "/publier", null), 200);
        for (int pro : List.of(510, 511)) {
            int id = JsonPath.read(corps(appeler("POST", "/invitations?missionId=" + m,
                    "{\"prestataireId\":" + pro + "}"), 201), "$.id");
            String route = "/invitations/" + id + "/negociation";
            corps(appeler("POST", route, """
                    {"action":"PROPOSER","montant":90,"revision":0}
                    """, pro, "GUIDE"), 200);
            if (pro == 510) {
                verifier(appeler("POST", route, """
                        {"action":"RETIRER","revision":1}
                        """, pro, "GUIDE"), 200, "$.statut", "RETIREE");
            } else {
                verifier(appeler("POST", route, """
                        {"action":"REFUSER","revision":1}
                        """), 200, "$.statut", "REFUSEE");
            }
            corps(appeler("POST", "/invitations/" + id + "/selection", null), 409);
        }
    }

    @Test
    void renouvelleLeDelaiEtBloqueUneReponseTardiveAvantLePlanificateur() throws Exception {
        int m = missionMinute("09:05");
        int id = inviterGuide(m, 701);
        String route = "/invitations/" + id + "/negociation";
        when(temps.instant()).thenReturn(DEBUT.plusSeconds(45));
        String r = corps(appeler("POST", route, """
                {"action":"PROPOSER","revision":1,"montant":180}
                """, 701, "GUIDE"), 200);
        assertThat(java.time.Instant.parse(JsonPath.read(r, "$.dateExpiration"))).isEqualTo(DEBUT.plusSeconds(105));
        when(temps.instant()).thenReturn(DEBUT.plusSeconds(95));
        echeances.traiter();
        echeances.traiter();
        assertThat(sql.queryForObject("select count(*) from mission_event_outbox where invitation_id=? and event_type='INVITATION_EXPIRING_SOON' and recipient_id=1", Integer.class, id)).isEqualTo(1);
        when(temps.instant()).thenReturn(DEBUT.plusSeconds(105));
        corps(appeler("POST", route, """
                {"action":"ACCEPTER","revision":2}
                """), 409);
        verifier(appeler("GET", "/invitations/" + id, null), 200, "$.statut", "EXPIREE");
        echeances.traiter();
        assertThat(sql.queryForObject("select count(*) from mission_event_outbox where invitation_id=? and event_type='INVITATION_EXPIRED'", Integer.class, id)).isEqualTo(2);
    }

    @Test
    void plafonneAuDebutTunisEtPreserveLesAccords() throws Exception {
        int m = missionMinute("09:01");
        when(temps.instant()).thenReturn(DEBUT.plusSeconds(30));
        int accepte = inviterGuide(m, 702);
        int expire = inviterGuide(m, 703);
        corps(appeler("POST", "/invitations/" + accepte + "/negociation", """
                {"action":"ACCEPTER","revision":1}
                """, 702, "GUIDE"), 200);
        when(temps.instant()).thenReturn(DEBUT.plusSeconds(61));
        echeances.traiter();
        verifier(appeler("GET", "/invitations/" + expire, null), 200, "$.statut", "EXPIREE");
        verifier(appeler("GET", "/invitations/" + accepte, null), 200, "$.statut", "ACCEPTEE");
        corps(appeler("POST", "/invitations/" + expire + "/reponse", """
                {"statut":"REFUSEE"}
                """, 703, "GUIDE"), 409);
        corps(appeler("POST", "/invitations?missionId=" + m, """
                {"prestataireId":704}
                """), 409);
    }

    private int missionMinute(String heure) throws Exception {
        int m = JsonPath.read(corps(appeler("POST", "/missions", """
                {"titre":"Visite","description":"Test","lieu":"Tunis","dateDebut":"2026-11-30","dateFin":"2026-11-30",
                 "heureDebut":"%s","langue":"fr","nombreGuides":1,"tarifGuide":150,"dureeInvitationMinutes":1}
                """.formatted(heure)), 201), "$.id");
        corps(appeler("POST", "/missions/" + m + "/publier", null), 200);
        return m;
    }

    private int inviterGuide(int m, int pro) throws Exception {
        return JsonPath.read(corps(appeler("POST", "/invitations?missionId=" + m,
                "{\"prestataireId\":" + pro + "}"), 201), "$.id");
    }

    @Test
    void protegeAbsencesEtBloqueLesInvitationsSurLaBorneIncluse() throws Exception {
        String url = "/missions/planning";
        String corps = """
                {"debut":"2026-12-02","fin":"2026-12-04","motif":"Privé"}
                """;
        corps(appeler("POST", url, corps), 403);
        corps(appeler("POST", url, corps, 901, "GUIDE"), 201);
        corps(appeler("POST", url, corps, 901, "GUIDE"), 409);
        int id = JsonPath.read(corps(appeler("GET", url, null, 901, "GUIDE"), 200), "$[0].id");
        corps(appeler("DELETE", url + "/" + id, null, 902, "CHAUFFEUR"), 404);
        String filtre = url + "/occupes?debut=2026-12-01&fin=2026-12-02";
        assertThat(corps(appeler("GET", filtre, null), 200)).contains("901").doesNotContain("Privé");
        int m = creerMission();
        corps(appeler("POST", "/missions/" + m + "/publier", null), 200);
        corps(appeler("POST", "/invitations?missionId=" + m, "{\"prestataireId\":901}"), 409);
        corps(appeler("DELETE", url + "/" + id, null, 901, "GUIDE"), 204);
        inviterGuide(m, 901);
    }

    @Test
    void uneSeuleSelectionSimultaneeEtLiberationApresAnnulation() throws Exception {
        int[] missions = {creerMission(), creerMission()};
        int[] ids = new int[2];
        for (int j=0; j<2; j++) {
            corps(appeler("POST", "/missions/" + missions[j] + "/publier", null), 200);
            ids[j] = inviterGuide(missions[j], 903);
            corps(appeler("POST", "/invitations/" + ids[j] + "/reponse",
                    "{\"statut\":\"ACCEPTEE\",\"tarifPropose\":145}", 903, "GUIDE"), 200);
        }
        String url = "/missions/planning/occupes?debut=2026-12-02&fin=2026-12-02";
        assertThat(corps(appeler("GET", url, null), 200)).doesNotContain("903");
        var barrier = new java.util.concurrent.CyclicBarrier(2);
        var essais = java.util.Arrays.stream(ids).mapToObj(id -> java.util.concurrent.CompletableFuture.supplyAsync(() -> {
            try {
                barrier.await(10, java.util.concurrent.TimeUnit.SECONDS);
                return appeler("POST", "/invitations/" + id + "/selection", null).statusCode();
            } catch (Exception e) { throw new RuntimeException(e); }
        })).toList();
        var codes = essais.stream().map(java.util.concurrent.CompletableFuture::join).toList();
        assertThat(codes).containsExactlyInAnyOrder(200, 409);
        int gagnant = codes.indexOf(200);
        assertThat(outbox.existsByInvitationIdAndEventType((long) ids[1-gagnant], MissionEventType.PLANNING_CONFLICT)).isTrue();
        assertThat(corps(appeler("GET", url, null), 200)).contains("903");
        corps(appeler("POST", "/missions/" + missions[gagnant] + "/annuler", null), 200);
        assertThat(corps(appeler("GET", url, null), 200)).doesNotContain("903");
    }

    private static final String DOSSIER = """
            {"tarif":145.5,"motivation":"Je connais les sites de Carthage."}
            """;

    private int missionCandidature() throws Exception {
        int m = creerMission();
        corps(appeler("POST", "/missions/" + m + "/publier", null), 200);
        when(professionnels.rechercher("GUIDE", "fr", null)).thenReturn(List.of(
                new Ms1ProfessionnelsClient.Professionnel(945L,"Test","Guide","GUIDE","","DISPONIBLE","fr",3)));
        return m;
    }

    @Test
    void candidatureSansOffrePuisConfirmationParAgence() throws Exception {
        int m = missionCandidature();
        String route = "/invitations/candidatures?missionId=" + m;
        String resultat = corps(appeler("POST", route, DOSSIER,945,"GUIDE"),201);
        int id = JsonPath.read(resultat,"$.id");
        assertThat(resultat).contains("SPONTANEE","Guide Test","Carthage","EN_NEGOCIATION");
        assertThat(JsonPath.parse(resultat).read("$.attendAgence",Boolean.class)).isTrue();
        assertThat(outbox.existsByInvitationIdAndEventType((long) id, MissionEventType.CANDIDATURE_SENT)).isTrue();
        corps(appeler("POST",route,DOSSIER,945,"GUIDE"),409);
        corps(appeler("POST","/invitations?missionId="+m,"{\"prestataireId\":945}"),409);
        String chemin = "/invitations/"+id+"/negociation";
        String accord = "{\"action\":\"ACCEPTER\",\"revision\":1}";
        corps(appeler("POST",chemin,accord,945,"GUIDE"),409);
        corps(appeler("POST",chemin,accord,99,"PRESTATAIRE"),403);
        String retenue = corps(appeler("POST",chemin,accord),200);
        assertThat(retenue).contains("RETENUE","ATTRIBUEE","145.5");
        corps(appeler("POST",chemin,accord),409);
        corps(appeler("POST","/missions/"+m+"/annuler",null),200);
    }

    @Test
    void candidatureControleProfilDatesEtRetrait() throws Exception {
        int m = missionCandidature();
        String route = "/invitations/candidatures?missionId=" + m;
        corps(appeler("POST",route,DOSSIER),403);
        corps(appeler("POST",route,DOSSIER,948,"CHAUFFEUR"),409);
        corps(appeler("POST",route,DOSSIER,946,"GUIDE"),409);
        corps(appeler("POST",route,DOSSIER.replace("145.5","-2"),945,"GUIDE"),400);
        String absence = "/missions/planning";
        corps(appeler("POST",absence,"{\"debut\":\"2026-12-02\",\"fin\":\"2026-12-03\",\"motif\":\"Congé\"}",945,"GUIDE"),201);
        corps(appeler("POST",route,DOSSIER,945,"GUIDE"),409);
        int cle = JsonPath.read(corps(appeler("GET",absence,null,945,"GUIDE"),200),"$[0].id");
        corps(appeler("DELETE",absence+"/"+cle,null,945,"GUIDE"),204);
        int id = JsonPath.read(corps(appeler("POST",route,DOSSIER,945,"GUIDE"),201),"$.id");
        String chemin = "/invitations/"+id+"/negociation";
        verifier(appeler("POST",chemin,"{\"action\":\"RETIRER\",\"revision\":1}",945,"GUIDE"),200,"$.statut","RETIREE");
        corps(appeler("POST",chemin,"{\"action\":\"ACCEPTER\",\"revision\":2}"),409);
    }

    @Test
    void candidatureNegocieeEtRefus() throws Exception {
        int m = missionCandidature();
        String route = "/invitations/candidatures?missionId=";
        int refuse = JsonPath.read(corps(appeler("POST",route+m,DOSSIER,945,"GUIDE"),201),"$.id");
        verifier(appeler("POST","/invitations/"+refuse+"/negociation","{\"action\":\"REFUSER\",\"revision\":1}"),200,"$.statut","REFUSEE");
        int autre = missionCandidature();
        int id = JsonPath.read(corps(appeler("POST",route+autre,DOSSIER,945,"GUIDE"),201),"$.id");
        String chemin = "/invitations/"+id+"/negociation";
        verifier(appeler("POST",chemin,"{\"action\":\"PROPOSER\",\"montant\":160,\"revision\":1}"),200,"$.attendAgence",false);
        verifier(appeler("POST",chemin,"{\"action\":\"ACCEPTER\",\"revision\":2}",945,"GUIDE"),200,"$.statut","RETENUE");
        corps(appeler("POST","/missions/"+autre+"/annuler",null),200);
    }

    @Test
    void administrateurRecruteEnSonNomSansAccesAuxAutresMissions() throws Exception {
        int autre = creerMission();
        corps(appeler("POST", "/missions/" + autre + "/publier", null, 88, "ADMIN"), 403);
        String saisie = """
                {"createurId":1,"titre":"Visite admin","description":"Un groupe","lieu":"Carthage",
                 "dateDebut":"2026-12-01","dateFin":"2026-12-02","langue":"fr",
                 "typePrestation":"GUIDE","nombreProfessionnels":1}
                """;
        String mission = corps(appeler("POST", "/missions", saisie, 88, "ADMIN"), 201);
        assertThat(JsonPath.parse(mission).read("$.createurId", Integer.class)).isEqualTo(88);
        int id = JsonPath.read(mission, "$.id");
        corps(appeler("POST", "/missions/" + id + "/publier", null), 403);
        corps(appeler("POST", "/missions/" + id + "/publier", null, 88, "ADMIN"), 200);
        int offre = publierOffre(7861, "GUIDE", "2026-12-10");
        corps(appeler("GET", "/offres/" + offre, null, 88, "ADMIN"), 200);
        String url = "/invitations/depuis-offre?missionId=" + id + "&offreId=" + offre;
        int invitation = JsonPath.read(corps(appeler("POST", url, null, 88, "ADMIN"), 201), "$.id");
        corps(appeler("GET", "/invitations?missionId=" + id, null, 89, "ADMIN"), 403);
        String accord = "{\"action\":\"ACCEPTER\",\"revision\":1}";
        String reponse = corps(appeler("POST", "/invitations/" + invitation + "/negociation", accord, 7861, "GUIDE"), 200);
        assertThat(reponse).contains("RETENUE", "ATTRIBUEE");
    }

    @Test
    void consultationGlobaleReserveeAdminSansDroitDeModification() throws Exception {
        int id = creerMission();
        for (String role : java.util.List.of("GUIDE", "CHAUFFEUR", "TOURISTE", "PRESTATAIRE")) {
            corps(appeler("GET", "/missions/toutes", null, 99, role), 403);
        }
        String toutes = corps(appeler("GET", "/missions/toutes", null, 99, "ADMIN"), 200);
        java.util.List<Integer> ids = JsonPath.read(toutes, "$[*].id");
        assertThat(ids).contains(id);
        String propres = corps(appeler("GET", "/missions", null, 99, "ADMIN"), 200);
        java.util.List<Integer> personnels = JsonPath.read(propres, "$[*].id");
        assertThat(personnels).doesNotContain(id);
        verifier(appeler("GET", "/missions/" + id, null, 99, "ADMIN"), 200, "$.statut", "BROUILLON");
        corps(appeler("GET", "/missions/" + id, null, 99, "PRESTATAIRE"), 403);
        corps(appeler("POST", "/missions/" + id + "/publier", null, 99, "ADMIN"), 403);
        corps(appeler("GET", "/invitations?missionId=" + id, null, 99, "ADMIN"), 403);
    }

    private int creerMission() throws Exception {
        String mission = corps(appeler("POST", "/missions", """
                {"createurId":987,"titre":"Visite","description":"Un groupe",
                 "lieu":"Carthage","dateDebut":"2026-12-01","dateFin":"2026-12-02",
                 "langue":"fr","typePrestation":"GUIDE","nombreProfessionnels":1}
                """), 201);
        assertThat(JsonPath.parse(mission).read("$.statut", String.class)).isEqualTo("BROUILLON");
        assertThat(JsonPath.parse(mission).read("$.createurId", Integer.class)).isEqualTo(1);
        assertThat(mission).doesNotContain("\"activiteId\"");
        return JsonPath.read(mission, "$.id");
    }

    @Test
    void vehiculeDuChauffeurPartageEntreOffresEtIndisponibilite() throws Exception {
        String url = "/offres/vehicule";
        var image = new java.awt.image.BufferedImage(8,8,java.awt.image.BufferedImage.TYPE_INT_RGB);
        var sortie = new java.io.ByteArrayOutputStream();
        javax.imageio.ImageIO.write(image, "jpg", sortie);
        String photo = java.util.Base64.getEncoder().encodeToString(sortie.toByteArray());
        String fiche = """
                {"marque":"Ford","modele":"Transit","type":"Minibus","places":12,"bagages":9,
                 "climatisation":true,"disponible":false,"photo":"data:image/jpeg;base64,%s"}
                """.formatted(photo);
        corps(appeler("PUT",url,fiche,905,"GUIDE"),403);
        corps(appeler("PUT",url,fiche),403);
        corps(appeler("PUT",url,fiche.replace(photo,"xyz"),904,"CHAUFFEUR"),400);
        corps(appeler("PUT",url,fiche.replace(":12",":0"),904,"CHAUFFEUR"),400);
        verifier(appeler("PUT",url,fiche,904,"CHAUFFEUR"),200,"$.places",12);
        verifier(appeler("GET",url,null,904,"CHAUFFEUR"),200,"$.bagages",9);
        assertThat(appeler("GET",url,null,905,"CHAUFFEUR").body()).doesNotContain("Transit");
        int id = publierOffre(904,"CHAUFFEUR","2026-12-10");
        assertThat(corps(appeler("GET","/offres/"+id,null),200)).contains("data:image/jpeg;base64,");
        assertThat(corps(appeler("GET","/offres",null),200)).contains("Transit").doesNotContain("data:image");
        String plage = "/missions/planning/occupes?debut=2026-12-01&fin=2026-12-02";
        assertThat(corps(appeler("GET",plage,null),200)).contains("904");
        corps(appeler("PUT",url,fiche.replace("false","true"),904,"CHAUFFEUR"),200);
        verifier(appeler("GET","/offres/"+id,null),200,"$.vehicule.disponible",true);
        assertThat(corps(appeler("GET",plage,null),200)).doesNotContain("904");
    }

    @Test
    void parcIsoleEtDisponibleSiUnVehiculeEstLibre() throws Exception {
        String url = "/offres/vehicules";
        String fiche = """
                {"marque":"Ford","modele":"Transit","type":"Minibus","places":12,
                 "bagages":9,"climatisation":true,"disponible":false}
                """;
        corps(appeler("POST", url, fiche, 3051, "GUIDE"), 403);
        String premier = corps(appeler("POST", url, fiche, 3051, "CHAUFFEUR"), 200);
        int id = JsonPath.read(premier, "$[0].id");
        String autre = fiche.replace("Transit", "Focus").replace("false", "true");
        String parc = corps(appeler("POST", url, autre, 3051, "CHAUFFEUR"), 200);
        assertThat(parc).contains("Transit", "Focus");
        int second = JsonPath.read(parc, "$[0].id");
        assertThat(second).isNotEqualTo(id);
        corps(appeler("PUT", url + "/" + id, autre, 3052, "CHAUFFEUR"), 404);
        corps(appeler("DELETE", url + "/" + id, null, 3052, "CHAUFFEUR"), 404);
        int offre = publierOffre(3051, "CHAUFFEUR", "2026-12-10");
        verifier(appeler("GET", "/offres/" + offre, null), 200, "$.vehicule.modele", "Focus");
        verifier(appeler("GET", "/offres/" + offre, null), 200, "$.vehicules[1].modele", "Transit");
        String plage = "/missions/planning/occupes?debut=2026-12-01&fin=2026-12-02";
        assertThat(corps(appeler("GET", plage, null), 200)).doesNotContain("3051");
        corps(appeler("PUT", url + "/" + second, autre.replace("true", "false"), 3051, "CHAUFFEUR"), 200);
        assertThat(corps(appeler("GET", plage, null), 200)).contains("3051");
        assertThat(corps(appeler("DELETE", url + "/" + second, null, 3051, "CHAUFFEUR"), 200))
                .contains("Transit").doesNotContain("Focus");
    }

    private int publierOffre(int professionnel, String type, String disponibleAu) throws Exception {
        var reponse = appeler("POST", "/offres", """
                {"prestataireId":%d,"services":"Visites","tarifPropose":120,"localisation":"carthage",
                 "langue":"FR","typePrestation":"%s","disponibleDu":"2026-11-30","disponibleAu":"%s"}
                """.formatted(professionnel, type, disponibleAu), professionnel, type);
        verifier(reponse, 201, "$.statut", "PUBLIEE");
        return JsonPath.read(reponse.body(), "$.id");
    }

    private HttpResponse<String> appeler(String methode, String chemin, String json) throws Exception {
        return appeler(methode, chemin, json, 1, "PRESTATAIRE");
    }

    private HttpResponse<String> appeler(String methode, String chemin, String json, long id, String role) throws Exception {
        HttpRequest requete = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api" + chemin))
                .timeout(Duration.ofSeconds(10))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + jeton(id, role))
                .method(methode, json == null ? HttpRequest.BodyPublishers.noBody() : HttpRequest.BodyPublishers.ofString(json))
                .build();
        return client.send(requete, HttpResponse.BodyHandlers.ofString());
    }

    private String corps(HttpResponse<String> reponse, int statut) {
        assertThat(reponse.statusCode()).as("Réponse HTTP : %s", reponse.body()).isEqualTo(statut);
        return reponse.body();
    }

    private void verifier(HttpResponse<String> reponse, int statut, String champ, Object attendu) {
        Object obtenu = JsonPath.read(corps(reponse, statut), champ);
        assertThat(obtenu).isEqualTo(attendu);
    }
}
