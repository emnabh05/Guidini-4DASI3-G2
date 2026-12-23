package com.guideme.ms1users.config;

import com.guideme.ms1users.entity.Role;
import com.guideme.ms1users.entity.StatutUtilisateur;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

/**
 * Cree la ligne MySQL du premier administrateur s'il n'existe pas. Aucun mot de passe n'est defini ici :
 * son compte Keycloak (et son mot de passe temporaire) est cree par la migration Keycloak
 * (guidini.migration.keycloak.enabled=true), voir README_KEYCLOAK.md.
 */
@Component
@org.springframework.core.annotation.Order(1)
@RequiredArgsConstructor
public class AdminInitializer implements CommandLineRunner {

    private final UtilisateurRepository repository;

    @Value("${guidini.admin.email:admin@guidini.tn}")
    private String emailAdmin;

    @Override
    public void run(String... args) {
        if (!repository.existsByEmail(emailAdmin)) {
            repository.save(Utilisateur.builder()
                    .nom("Admin").prenom("Guidini")
                    .email(emailAdmin)
                    .role(Role.ADMIN)
                    .statut(StatutUtilisateur.ACTIF)
                    .build());
        }
    }
}
