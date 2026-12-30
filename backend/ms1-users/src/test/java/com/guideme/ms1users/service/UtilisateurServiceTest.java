package com.guideme.ms1users.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import com.guideme.ms1users.messaging.AdminEventPublisher;
import com.guideme.ms1users.dto.UtilisateurRequest;
import com.guideme.ms1users.dto.UtilisateurResponse;
import com.guideme.ms1users.entity.Role;
import com.guideme.ms1users.entity.StatutUtilisateur;
import com.guideme.ms1users.entity.TypeActionAdmin;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.exception.EmailAlreadyUsedException;
import com.guideme.ms1users.exception.InvalidOperationException;
import com.guideme.ms1users.keycloak.KeycloakAdminClient;
import com.guideme.ms1users.keycloak.KeycloakException;
import com.guideme.ms1users.repository.UtilisateurRepository;
import com.guideme.ms1users.security.AccesUtilisateur;
import java.util.Optional;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;
import com.guideme.ms1users.dto.PrestataireRequest;
import com.guideme.ms1users.dto.ProfilTouristeRequest;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class UtilisateurServiceTest {

    @Mock UtilisateurRepository repository;
    @Mock KeycloakAdminClient keycloak;
    @Mock AccesUtilisateur acces;
    @Mock JournalAdmin journal;
    @Mock ProfilTouristeService profilTouristeService;
    @Mock PrestataireService prestataireService;
    @Mock ProfilProfessionnelService profilProfessionnelService;
    @Mock AdminEventPublisher adminEvents;
    UtilisateurService service;

    @BeforeEach
    void init() {
                service = new UtilisateurService(repository, profilTouristeService, prestataireService,
                profilProfessionnelService, keycloak, acces, journal, adminEvents);

        when(repository.saveAndFlush(any(Utilisateur.class))).thenAnswer(i -> {
            Utilisateur u = i.getArgument(0);
            if (u.getIdUtilisateur() == null) u.setIdUtilisateur(42L);
            return u;
        });
        when(repository.save(any(Utilisateur.class))).thenAnswer(i -> i.getArgument(0));
    }

    @AfterEach
    void nettoyer() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) TransactionSynchronizationManager.clearSynchronization();
    }

    private static UtilisateurRequest demande(Role role) {
        return new UtilisateurRequest("Ben", "Ali", "ali@test.tn", "20123456", role, "Motdepasse1");
    }

    @Test
    void inscription_creeLeCompteKeycloakAvecGuidiniIdEtRole_etLieLeKeycloakId() {
        when(keycloak.creer(any())).thenReturn("kc-uuid-1");
        UtilisateurResponse r = service.create(demande(Role.TOURISTE));

        ArgumentCaptor<KeycloakAdminClient.Compte> c = ArgumentCaptor.forClass(KeycloakAdminClient.Compte.class);
        verify(keycloak).creer(c.capture());
        assertThat(c.getValue().guidiniId()).isEqualTo(42L);
        assertThat(c.getValue().role()).isEqualTo(Role.TOURISTE);
        assertThat(c.getValue().motDePasse()).isEqualTo("Motdepasse1");
        ArgumentCaptor<Utilisateur> u = ArgumentCaptor.forClass(Utilisateur.class);
        verify(repository).save(u.capture());
        assertThat(u.getValue().getKeycloakId()).isEqualTo("kc-uuid-1");
        assertThat(u.getValue().getMotDePasse()).as("aucun mot de passe stocke dans MySQL").isNull();
        assertThat(r.statut()).isEqualTo(StatutUtilisateur.ACTIF);
    }

       @Test
    void prestataire_estCreeEnAttenteDeValidation_etSonProfilEstCree() {
        when(keycloak.creer(any())).thenReturn("kc-2");
        UtilisateurRequest req = new UtilisateurRequest("Ben", "Ali", "ali@test.tn", "20123456",
                Role.PRESTATAIRE, "Motdepasse1",
                null, new PrestataireRequest("Agence Test", "1234567A", "Tunis", null), null);

        assertThat(service.create(req).statut()).isEqualTo(StatutUtilisateur.EN_ATTENTE_VALIDATION);
        verify(prestataireService).create(eq(42L), any(PrestataireRequest.class));
    }

    private static org.springframework.security.oauth2.jwt.Jwt jetonGoogle(boolean emailVerifie, String... roles) {
        return org.springframework.security.oauth2.jwt.Jwt.withTokenValue("t").header("alg", "RS256").subject("kc-google")
                .claim("email", "sami@gmail.com").claim("email_verified", emailVerifie).claim("given_name", "Sami")
                .claim("realm_access", java.util.Map.of("roles", java.util.List.of(roles))).build();
    }

    @Test
    void premiereConnexionGoogle_creeUnTouristeActif_etLeRelieAKeycloak() {
        UtilisateurResponse r = service.premiereConnexion(jetonGoogle(true, "offline_access"));
        assertThat(r.role()).isEqualTo(Role.TOURISTE);
        assertThat(r.statut()).isEqualTo(StatutUtilisateur.ACTIF);
        assertThat(r.nom()).as("pas de nom de famille dans Google").isEqualTo("Sami");
        verify(keycloak).rattacher("kc-google", 42L, Role.TOURISTE);
    }

    @Test
    void premiereConnexionGoogle_dejaFaite_neCreePasDeDoublon() {
        when(repository.findByKeycloakId("kc-google")).thenReturn(Optional.of(Utilisateur.builder().idUtilisateur(8L)
                .keycloakId("kc-google").role(Role.TOURISTE).statut(StatutUtilisateur.ACTIF).build()));
        assertThat(service.premiereConnexion(jetonGoogle(true)).idUtilisateur()).isEqualTo(8L);
        verify(repository, never()).saveAndFlush(any());
        verify(keycloak).rattacher("kc-google", 8L, Role.TOURISTE);
    }

    @Test
    void premiereConnexionGoogle_refuseEmailNonVerifie_emailDejaPris_etRoleExistant() {
        assertThatThrownBy(() -> service.premiereConnexion(jetonGoogle(false))).hasMessageContaining("403");
        assertThatThrownBy(() -> service.premiereConnexion(jetonGoogle(true, "ADMIN"))).hasMessageContaining("403");
        when(repository.existsByEmail("sami@gmail.com")).thenReturn(true);
        assertThatThrownBy(() -> service.premiereConnexion(jetonGoogle(true))).isInstanceOf(EmailAlreadyUsedException.class);
        verify(repository, never()).saveAndFlush(any());
        verify(keycloak, never()).rattacher(any(), any(), any());
    }

    @Test
    void prestataireSansRaisonSociale_400() {
        when(keycloak.creer(any())).thenReturn("kc-2");
        assertThatThrownBy(() -> service.create(demande(Role.PRESTATAIRE)))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("400");
    }

    @Test
    void touriste_avecPreferences_creeSonProfil() {
        when(keycloak.creer(any())).thenReturn("kc-4");
        UtilisateurRequest req = new UtilisateurRequest("Ben", "Ali", "ali@test.tn", "20123456",
                Role.TOURISTE, "Motdepasse1",
                new ProfilTouristeRequest("Culture", "Tunisie", "fr"), null, null);

        service.create(req);
        verify(profilTouristeService).create(eq(42L), any(ProfilTouristeRequest.class));
    }

    @Test
    void roleAdmin_refuseALInscriptionPublique_etKeycloakNestPasAppele() {
        when(acces.estAdmin()).thenReturn(false);
        assertThatThrownBy(() -> service.create(demande(Role.ADMIN)))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("403");
        verify(keycloak, never()).creer(any());
        verify(repository, never()).saveAndFlush(any());
    }

    @Test
    void roleAdmin_autoriseSiAppelantAdmin() {
        when(acces.estAdmin()).thenReturn(true);
        when(keycloak.creer(any())).thenReturn("kc-3");
        assertThat(service.create(demande(Role.ADMIN)).role()).isEqualTo(Role.ADMIN);
    }

    @Test
    void emailDejaPresentEnBase_409_sansToucherKeycloak() {
        when(repository.existsByEmail("ali@test.tn")).thenReturn(true);
        assertThatThrownBy(() -> service.create(demande(Role.TOURISTE))).isInstanceOf(EmailAlreadyUsedException.class);
        verify(keycloak, never()).creer(any());
    }

    @Test
    void conflitKeycloak_devientEmailDejaUtilise() {
        when(keycloak.creer(any())).thenThrow(new KeycloakException(KeycloakException.Type.CONFLIT, "existe"));
        assertThatThrownBy(() -> service.create(demande(Role.TOURISTE))).isInstanceOf(EmailAlreadyUsedException.class);
    }

    @Test
    void keycloakIndisponible_proprageLErreur_pourAnnulerLaTransactionMysql() {
        when(keycloak.creer(any())).thenThrow(new KeycloakException(KeycloakException.Type.INDISPONIBLE, "down"));
        assertThatThrownBy(() -> service.create(demande(Role.TOURISTE))).isInstanceOf(KeycloakException.class);
        verify(repository, never()).save(any());
    }

    @Test
    void compensation_siMysqlNeCommitePas_lecompteKeycloakEstSupprime() {
        TransactionSynchronizationManager.initSynchronization();
        when(keycloak.creer(any())).thenReturn("kc-orphelin");
        service.create(demande(Role.TOURISTE));
        var synchros = TransactionSynchronizationManager.getSynchronizations();
        assertThat(synchros).hasSize(1);
        synchros.forEach(s -> s.afterCompletion(TransactionSynchronization.STATUS_ROLLED_BACK));
        verify(keycloak).supprimerSilencieux("kc-orphelin");
    }

    @Test
    void compensation_pasDeSuppressionSiCommit() {
        TransactionSynchronizationManager.initSynchronization();
        when(keycloak.creer(any())).thenReturn("kc-ok");
        service.create(demande(Role.TOURISTE));
        TransactionSynchronizationManager.getSynchronizations()
                .forEach(s -> s.afterCompletion(TransactionSynchronization.STATUS_COMMITTED));
        verify(keycloak, never()).supprimerSilencieux(any());
    }

    // ---- statut ----

    private Utilisateur existant(long id, StatutUtilisateur statut) {
        Utilisateur u = Utilisateur.builder().idUtilisateur(id).nom("N").prenom("P").email("p@t.tn")
                .role(Role.PRESTATAIRE).statut(statut).keycloakId("kc-" + id).build();
        when(repository.findById(id)).thenReturn(Optional.of(u));
        return u;
    }

    @Test
    void suspension_desactiveLeCompteKeycloakEtFermeSesSessions() {
        existant(7, StatutUtilisateur.ACTIF);
        when(acces.idCourant()).thenReturn(1L);
        assertThat(service.changerStatut(7L, StatutUtilisateur.SUSPENDU).statut()).isEqualTo(StatutUtilisateur.SUSPENDU);
        verify(keycloak).definirActif("kc-7", false);
    }

    @Test
    void reactivation_reactiveLeCompteKeycloak() {
        existant(7, StatutUtilisateur.SUSPENDU);
        when(acces.idCourant()).thenReturn(1L);
        service.changerStatut(7L, StatutUtilisateur.ACTIF);
        verify(keycloak).definirActif("kc-7", true);
    }

    @Test
    void decisionsSurUnCompte_noteesDansLHistorique() {
        when(acces.idCourant()).thenReturn(1L);
        existant(7, StatutUtilisateur.EN_ATTENTE_VALIDATION);
        service.changerStatut(7L, StatutUtilisateur.ACTIF);
        verify(journal).noter(eq(TypeActionAdmin.COMPTE_ACCEPTE), any(), any());
        service.changerStatut(7L, StatutUtilisateur.ACTIF); // aucun changement : rien de plus
        service.changerStatut(7L, StatutUtilisateur.SUSPENDU);
        verify(journal).noter(eq(TypeActionAdmin.COMPTE_SUSPENDU), any(), any());
        service.changerStatut(7L, StatutUtilisateur.ACTIF);
        verify(journal).noter(eq(TypeActionAdmin.COMPTE_REACTIVE), any(), any());
        existant(8, StatutUtilisateur.EN_ATTENTE_VALIDATION);
        service.changerStatut(8L, StatutUtilisateur.DESACTIVE);
        verify(journal).noter(eq(TypeActionAdmin.COMPTE_REFUSE), any(), any());
        org.mockito.Mockito.verifyNoMoreInteractions(journal);
    }

    @Test
    void adminNePeutPasSeSuspendreLuiMeme_niPoserUnStatutDeValidation() {
        existant(1, StatutUtilisateur.ACTIF);
        when(acces.idCourant()).thenReturn(1L);
        assertThatThrownBy(() -> service.changerStatut(1L, StatutUtilisateur.SUSPENDU)).isInstanceOf(InvalidOperationException.class);
        existant(8, StatutUtilisateur.ACTIF);
        assertThatThrownBy(() -> service.changerStatut(8L, StatutUtilisateur.EN_ATTENTE_VALIDATION))
                .isInstanceOf(InvalidOperationException.class);
        verify(keycloak, never()).definirActif(any(), eq(false));
    }

    // ---- vie privee ----

    @Test
    void consulterUnAutreCompte_masqueEmailEtTelephone() {
        Utilisateur u = existant(5, StatutUtilisateur.ACTIF);
        u.setTelephone("20123456");
        when(acces.proprietaireOuAdmin(5L)).thenReturn(false);
        UtilisateurResponse r = service.getById(5L);
        assertThat(r.email()).isNull();
        assertThat(r.telephone()).isNull();
        assertThat(r.role()).isEqualTo(Role.PRESTATAIRE);
        assertThat(r.statut()).isEqualTo(StatutUtilisateur.ACTIF);
        when(acces.proprietaireOuAdmin(5L)).thenReturn(true);
        assertThat(service.getById(5L).email()).isEqualTo("p@t.tn");
    }

    @Test
    void nonAdmin_nePeutPasSeDonnerLeRoleAdmin() {
        existant(5, StatutUtilisateur.ACTIF).setRole(Role.TOURISTE);
        when(acces.estAdmin()).thenReturn(false);
        assertThatThrownBy(() -> service.update(5L, new UtilisateurRequest("N", "P", "p@t.tn", null, Role.ADMIN, null)))
                .isInstanceOf(ResponseStatusException.class).hasMessageContaining("403");
        verify(keycloak, never()).changerRole(any(), any());
    }
}
