package com.guideme.ms5airecommendations.repository;

import com.guideme.ms5airecommendations.domain.InteretsTouriste;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface InteretsTouristeRepository extends JpaRepository<InteretsTouriste, Long> {

    List<InteretsTouriste> findByThemesContaining(String code);
}
