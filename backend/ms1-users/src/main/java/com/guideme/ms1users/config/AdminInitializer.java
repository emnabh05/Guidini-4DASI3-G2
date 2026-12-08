package com.guideme.ms1users.config;

import com.guideme.ms1users.entity.Role;
import com.guideme.ms1users.entity.StatutUtilisateur;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class AdminInitializer implements CommandLineRunner {

    private final UtilisateurRepository repository;
    private final PasswordEncoder encoder;

    @Override
    public void run(String... args) {
        if (!repository.existsByEmail("admin@guidini.tn")) {
            repository.save(Utilisateur.builder()
                    .nom("Admin").prenom("Guidini")
                    .email("admin@guidini.tn")
                    .motDePasse(encoder.encode("Admin123!"))
                    .role(Role.ADMIN)
                    .statut(StatutUtilisateur.ACTIF)
                    .build());
        }
    }
}