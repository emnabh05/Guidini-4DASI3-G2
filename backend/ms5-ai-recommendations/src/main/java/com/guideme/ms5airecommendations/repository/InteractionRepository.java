package com.guideme.ms5airecommendations.repository;

import com.guideme.ms5airecommendations.domain.Interaction;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InteractionRepository extends JpaRepository<Interaction, Long> {

    List<Interaction> findByIdTouriste(Long idTouriste);

    void deleteByTheme(String theme);
}
