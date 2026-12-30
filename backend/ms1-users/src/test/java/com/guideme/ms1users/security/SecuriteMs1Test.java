package com.guideme.ms1users.security;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.guideme.ms1users.config.SecurityConfig;
import com.guideme.ms1users.controller.AdminUtilisateurController;
import com.guideme.ms1users.controller.DocumentController;
import com.guideme.ms1users.controller.PrestataireController;
import com.guideme.ms1users.controller.ProfilTouristeController;
import com.guideme.ms1users.controller.UtilisateurController;
import com.guideme.ms1users.dto.FichierResponse;
import com.guideme.ms1users.dto.UtilisateurResponse;
import com.guideme.ms1users.entity.Role;
import com.guideme.ms1users.entity.StatutUtilisateur;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.repository.UtilisateurRepository;
import com.guideme.ms1users.service.DocumentProfessionnelService;
import com.guideme.ms1users.service.PrestataireService;
import com.guideme.ms1users.service.ProfilTouristeService;
import com.guideme.ms1users.service.UtilisateurService;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

/** Regles 401/403 de MS1 avec de vrais JWT signes (RS256) valides par le meme validateur que la production. */
@WebMvcTest(controllers = {UtilisateurController.class, AdminUtilisateurController.class, DocumentController.class,
        ProfilTouristeController.class, PrestataireController.class})
@Import({SecurityConfig.class, SecuriteMs1Test.Cles.class, AccesUtilisateur.class})
class SecuriteMs1Test {

    static final JetonsKeycloak KC = new JetonsKeycloak();

    @TestConfiguration
    @org.springframework.security.config.annotation.web.configuration.EnableWebSecurity
    static class Cles {
        @Bean
        @Primary
        JwtDecoder decodeurDeTest() {
            NimbusJwtDecoder d = NimbusJwtDecoder.withPublicKey(KC.publique).build();
            d.setJwtValidator(SecurityConfig.validateurs(JetonsKeycloak.ISSUER, JetonsKeycloak.AUDIENCE));
            return d;
        }
    }

    @Autowired MockMvc mvc;
    @MockitoBean UtilisateurRepository repository;
    @MockitoBean UtilisateurService utilisateurs;
    @MockitoBean DocumentProfessionnelService documents;
    @MockitoBean ProfilTouristeService profilsTouriste;
    @MockitoBean PrestataireService prestataires;

    private static Utilisateur compte(long id, String sub, Role role, StatutUtilisateur statut) {
        return Utilisateur.builder().idUtilisateur(id).keycloakId(sub).role(role).statut(statut)
                .nom("N").prenom("P").email("e" + id + "@t.tn").build();
    }

    private String bearer(String sub, Long id, String... roles) {
        return "Bearer " + KC.jeton(sub, id, List.of(roles));
    }

    private void compteExiste(long id, String sub, Role role, StatutUtilisateur statut) {
        when(repository.findById(id)).thenReturn(Optional.of(compte(id, sub, role, statut)));
    }

    // ---- authentification ----

    @Test
    void sansJeton_401() throws Exception {
        mvc.perform(get("/api/utilisateurs/me")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/utilisateurs/5")).andExpect(status().isUnauthorized());
    }

    @Test
    void inscriptionPublique_sansJeton_accessible() throws Exception {
        when(utilisateurs.create(any())).thenReturn(new UtilisateurResponse(1L, "N", "P", "e@t.tn", null,
                Role.TOURISTE, StatutUtilisateur.ACTIF, null, null));
        mvc.perform(post("/api/utilisateurs").contentType(MediaType.APPLICATION_JSON).with(csrf())
                .content("{\"nom\":\"N\",\"prenom\":\"P\",\"email\":\"e@t.tn\",\"role\":\"TOURISTE\",\"motDePasse\":\"Motdepasse1\"}"))
                .andExpect(status().isCreated());
    }

    @Test
    void jsonMalEcritOuRoleInconnu_400_avecExplication() throws Exception {
        for (String corps : List.of("{mal", "", "{\"role\":\"INCONNU\"}")) {
            mvc.perform(post("/api/utilisateurs").contentType(MediaType.APPLICATION_JSON).with(csrf()).content(corps))
                    .andExpect(status().isBadRequest())
                    .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                    .andExpect(jsonPath("$.title").value("Requete illisible"))
                    .andExpect(jsonPath("$.message").isNotEmpty());
        }
    }

    @Test
    void fichierDunDocument_401SansJeton_etTelechargementSansCache() throws Exception {
        mvc.perform(get("/api/documents/3/fichier")).andExpect(status().isUnauthorized());
        compteExiste(5, "kc-5", Role.GUIDE, StatutUtilisateur.EN_ATTENTE_VALIDATION);
        when(documents.fichier(3L)).thenReturn(new FichierResponse("cin.pdf", "application/pdf", new byte[] {1, 2}));
        mvc.perform(get("/api/documents/3/fichier").header("Authorization", bearer("kc-5", 5L, "GUIDE")))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andExpect(content().bytes(new byte[] {1, 2}))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
    }

    @Test
    void jetonInvalide_401() throws Exception {
        mvc.perform(get("/api/utilisateurs/me").header("Authorization", "Bearer n.importe.quoi"))
                .andExpect(status().isUnauthorized());
        // signe par une autre cle
        mvc.perform(get("/api/utilisateurs/me")
                .header("Authorization", "Bearer " + JetonsKeycloak.signeParUneAutreCle("kc-1", 1L)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void jetonExpire_issuerOuAudienceIncorrects_401() throws Exception {
        String expire = KC.jeton("kc-1", 1L, List.of("TOURISTE"), JetonsKeycloak.ISSUER, List.of("guidini-api"),
                Instant.now().minusSeconds(120), KC.privee());
        String mauvaisIssuer = KC.jeton("kc-1", 1L, List.of("TOURISTE"), "http://evil/realms/Guidini",
                List.of("guidini-api"), Instant.now().plusSeconds(300), KC.privee());
        String mauvaiseAudience = KC.jeton("kc-1", 1L, List.of("TOURISTE"), JetonsKeycloak.ISSUER,
                List.of("account"), Instant.now().plusSeconds(300), KC.privee());
        for (String t : List.of(expire, mauvaisIssuer, mauvaiseAudience)) {
            mvc.perform(get("/api/utilisateurs/me").header("Authorization", "Bearer " + t))
                    .andExpect(status().isUnauthorized());
        }
    }

    // ---- roles ----

    @Test
    void roleInsuffisant_403_adminAutorise() throws Exception {
        compteExiste(1, "kc-1", Role.TOURISTE, StatutUtilisateur.ACTIF);
        compteExiste(9, "kc-9", Role.ADMIN, StatutUtilisateur.ACTIF);
        mvc.perform(get("/api/utilisateurs").header("Authorization", bearer("kc-1", 1L, "TOURISTE")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/utilisateurs").header("Authorization", bearer("kc-9", 9L, "ADMIN")))
                .andExpect(status().isOk());
        mvc.perform(patch("/api/admin/utilisateurs/1/statut").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"statut\":\"SUSPENDU\"}").header("Authorization", bearer("kc-1", 1L, "TOURISTE")))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/utilisateurs/1").header("Authorization", bearer("kc-1", 1L, "TOURISTE")))
                .andExpect(status().isForbidden());
    }

    @Test
    void rolesTechniquesKeycloak_nedonnentAucunDroit() throws Exception {
        compteExiste(1, "kc-1", Role.TOURISTE, StatutUtilisateur.ACTIF);
        mvc.perform(get("/api/utilisateurs").header("Authorization",
                bearer("kc-1", 1L, "offline_access", "uma_authorization", "default-roles-guidini")))
                .andExpect(status().isForbidden());
    }

    // ---- propriete ----

    @Test
    void touristeNePeutModifierNiLireLeProfilDunAutre_403() throws Exception {
        compteExiste(1, "kc-1", Role.TOURISTE, StatutUtilisateur.ACTIF);
        mvc.perform(get("/api/utilisateurs/2/profil-touriste").header("Authorization", bearer("kc-1", 1L, "TOURISTE")))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/utilisateurs/2").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"nom\":\"N\",\"prenom\":\"P\",\"email\":\"x@t.tn\",\"role\":\"TOURISTE\"}")
                .header("Authorization", bearer("kc-1", 1L, "TOURISTE")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/documents/mes-documents?idUtilisateur=2").header("Authorization", bearer("kc-1", 1L, "TOURISTE")))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/documents").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"idUtilisateur\":2,\"typeDocument\":\"CIN\",\"cheminFichier\":\"f.pdf\"}")
                .header("Authorization", bearer("kc-1", 1L, "TOURISTE")))
                .andExpect(status().isForbidden());
    }

    @Test
    void proprietaireEtAdmin_peuventLireLeurProfil() throws Exception {
        compteExiste(1, "kc-1", Role.TOURISTE, StatutUtilisateur.ACTIF);
        compteExiste(9, "kc-9", Role.ADMIN, StatutUtilisateur.ACTIF);
        mvc.perform(get("/api/utilisateurs/1/profil-touriste").header("Authorization", bearer("kc-1", 1L, "TOURISTE")))
                .andExpect(status().isOk());
        mvc.perform(get("/api/utilisateurs/1/profil-touriste").header("Authorization", bearer("kc-9", 9L, "ADMIN")))
                .andExpect(status().isOk());
    }

    // ---- statut du compte et rattachement ----

    @Test
    void compteSuspenduOuDesactive_403_memeAvecJetonValide() throws Exception {
        compteExiste(3, "kc-3", Role.PRESTATAIRE, StatutUtilisateur.SUSPENDU);
        compteExiste(4, "kc-4", Role.PRESTATAIRE, StatutUtilisateur.DESACTIVE);
        mvc.perform(get("/api/utilisateurs/me").header("Authorization", bearer("kc-3", 3L, "PRESTATAIRE")))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/utilisateurs/me").header("Authorization", bearer("kc-4", 4L, "PRESTATAIRE")))
                .andExpect(status().isForbidden());
    }

    @Test
    void compteEnAttenteDeValidation_resteAuthentifie() throws Exception {
        compteExiste(5, "kc-5", Role.GUIDE, StatutUtilisateur.EN_ATTENTE_VALIDATION);
        mvc.perform(get("/api/utilisateurs/me").header("Authorization", bearer("kc-5", 5L, "GUIDE")))
                .andExpect(status().isOk());
    }

    @Test
    void guidiniIdFalsifie_ouCompteInconnu_403() throws Exception {
        // le jeton pretend etre l'utilisateur 1 mais son sub ne correspond pas au keycloakId enregistre
        compteExiste(1, "kc-legitime", Role.ADMIN, StatutUtilisateur.ACTIF);
        mvc.perform(get("/api/utilisateurs").header("Authorization", bearer("kc-autre", 1L, "ADMIN")))
                .andExpect(status().isForbidden());
        // aucun compte Guidini pour ce sub
        when(repository.findByKeycloakId(eq("kc-inconnu"))).thenReturn(Optional.empty());
        mvc.perform(get("/api/utilisateurs/me").header("Authorization", bearer("kc-inconnu", null, "TOURISTE")))
                .andExpect(status().isForbidden());
    }

    @Test
    void premiereConnexion_seuleRouteOuverteAUnJetonSansCompte() throws Exception {
        String google = bearer("kc-google", null, "offline_access");
        mvc.perform(post("/api/utilisateurs/premiere-connexion").with(csrf()).header("Authorization", google))
                .andExpect(status().isOk());
        mvc.perform(get("/api/utilisateurs/me").header("Authorization", google)).andExpect(status().isForbidden());
        mvc.perform(post("/api/utilisateurs/premiere-connexion").with(csrf())).andExpect(status().isUnauthorized());
        // un guidini_id qui ne correspond a aucun compte reste refuse
        mvc.perform(post("/api/utilisateurs/premiere-connexion").with(csrf())
                .header("Authorization", bearer("kc-google", 77L, "TOURISTE"))).andExpect(status().isForbidden());
    }

    @Test
    void sansGuidiniId_leCompteEstRetrouveParKeycloakId() throws Exception {
        when(repository.findByKeycloakId("kc-7")).thenReturn(Optional.of(compte(7, "kc-7", Role.TOURISTE, StatutUtilisateur.ACTIF)));
        mvc.perform(get("/api/utilisateurs/me").header("Authorization", bearer("kc-7", null, "TOURISTE")))
                .andExpect(status().isOk());
    }
}
