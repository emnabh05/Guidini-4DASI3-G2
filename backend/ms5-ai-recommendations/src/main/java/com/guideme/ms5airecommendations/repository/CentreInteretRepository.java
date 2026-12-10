package com.guideme.ms5airecommendations.repository;

import com.guideme.ms5airecommendations.domain.CentreInteret;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CentreInteretRepository extends JpaRepository<CentreInteret, Long> {

    boolean existsByCode(String code);
}
