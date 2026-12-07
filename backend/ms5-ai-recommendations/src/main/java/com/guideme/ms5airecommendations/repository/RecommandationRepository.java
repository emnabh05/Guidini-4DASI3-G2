package com.guideme.ms5airecommendations.repository;

import com.guideme.ms5airecommendations.domain.Recommandation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface RecommandationRepository extends JpaRepository<Recommandation, Long> {

    List<Recommandation> findByIdTouristeOrderByDateGenerationDescIdDesc(Long idTouriste);
}
