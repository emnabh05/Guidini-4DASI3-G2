package com.guideme.ms1users.repository;

import com.guideme.ms1users.entity.Utilisateur;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface UtilisateurRepository extends JpaRepository<Utilisateur, Long> {
    boolean existsByEmail(String email);
    boolean existsByEmailAndIdUtilisateurNot(String email, Long idUtilisateur);
    Optional<Utilisateur> findByEmail(String email);
    Optional<Utilisateur> findByKeycloakId(String keycloakId);
    java.util.List<Utilisateur> findByKeycloakIdIsNull();
}