package com.guideme.ms1users.config;

import com.guideme.ms1users.entity.StatutUtilisateur;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.keycloak.KeycloakAdminClient;
import com.guideme.ms1users.repository.UtilisateurRepository;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardOpenOption;
import java.security.SecureRandom;
import java.util.List;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/**
 * Migration (non destructive, rejouable) des comptes MySQL sans keycloakId vers Keycloak.
 * Les hash BCrypt ne sont PAS migres : chaque compte recoit un mot de passe temporaire aleatoire que l'utilisateur doit
 * changer a sa premiere connexion. Les mots de passe temporaires sont ecrits uniquement dans un fichier CSV local
 * (a remettre aux utilisateurs puis a supprimer) : jamais dans les journaux.
 * Les donnees MySQL (ids, profils, anciens hash) ne sont pas modifiees, hors renseignement de keycloakId.
 */
@Component
@Order(10)
@ConditionalOnProperty(name = "guidini.migration.keycloak.enabled", havingValue = "true")
public class MigrationKeycloakRunner implements CommandLineRunner {

    private static final Logger LOG = LoggerFactory.getLogger(MigrationKeycloakRunner.class);
    private static final String ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

    private final UtilisateurRepository repository;
    private final KeycloakAdminClient keycloak;
    private final Path sortie;
    private final SecureRandom hasard = new SecureRandom();

    public MigrationKeycloakRunner(UtilisateurRepository repository, KeycloakAdminClient keycloak,
                                   @Value("${guidini.migration.keycloak.output}") String sortie) {
        this.repository = repository;
        this.keycloak = keycloak;
        this.sortie = Path.of(sortie);
    }

    @Override
    public void run(String... args) throws IOException {
        List<Utilisateur> aMigrer = repository.findByKeycloakIdIsNull();
        LOG.info("Migration Keycloak : {} compte(s) a migrer.", aMigrer.size());
        int crees = 0, lies = 0, echecs = 0;
        for (Utilisateur u : aMigrer) {
            try {
                boolean actif = u.getStatut() != StatutUtilisateur.SUSPENDU && u.getStatut() != StatutUtilisateur.DESACTIVE;
                Optional<String> existant = keycloak.trouverParEmail(u.getEmail());
                if (existant.isPresent()) {
                    keycloak.mettreAJourProfil(existant.get(), u.getEmail(), u.getPrenom(), u.getNom(), u.getIdUtilisateur());
                    keycloak.changerRole(existant.get(), u.getRole());
                    u.setKeycloakId(existant.get());
                    lies++;
                } else {
                    String motDePasse = genererMotDePasse();
                    String id = keycloak.creer(new KeycloakAdminClient.Compte(u.getEmail(), u.getPrenom(), u.getNom(),
                            u.getRole(), u.getIdUtilisateur(), actif, motDePasse, true));
                    u.setKeycloakId(id);
                    ecrire(u.getEmail() + ";" + motDePasse + System.lineSeparator());
                    crees++;
                }
                repository.save(u);
            } catch (RuntimeException ex) {
                echecs++;
                LOG.error("Migration Keycloak impossible pour l'utilisateur {} : {}", u.getIdUtilisateur(), ex.getMessage());
            }
        }
        LOG.info("Migration Keycloak terminee : {} cree(s), {} lie(s), {} echec(s). Mots de passe temporaires : {}",
                crees, lies, echecs, crees > 0 ? sortie.toAbsolutePath() : "(aucun)");
    }

    private void ecrire(String ligne) throws IOException {
        Files.writeString(sortie, ligne, StandardCharsets.UTF_8, StandardOpenOption.CREATE, StandardOpenOption.APPEND);
    }

    private String genererMotDePasse() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 16; i++) sb.append(ALPHABET.charAt(hasard.nextInt(ALPHABET.length())));
        return sb.toString();
    }
}
