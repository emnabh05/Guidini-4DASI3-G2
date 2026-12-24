package com.guideme.ms5airecommendations.repository;

import java.time.LocalDate;
import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

import com.guideme.ms5airecommendations.domain.Promotion;

public interface PromotionRepository extends JpaRepository<Promotion, Long> {

    List<Promotion> findByDateDebutLessThanEqualAndDateFinGreaterThanEqual(LocalDate debut, LocalDate fin);
}
