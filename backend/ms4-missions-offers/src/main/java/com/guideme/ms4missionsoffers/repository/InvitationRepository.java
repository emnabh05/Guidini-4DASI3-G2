package com.guideme.ms4missionsoffers.repository;

import com.guideme.ms4missionsoffers.domain.Invitation;
import java.time.Instant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import com.guideme.ms4missionsoffers.domain.StatutInvitation;
import com.guideme.ms4missionsoffers.domain.TypePrestation;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface InvitationRepository extends JpaRepository<Invitation, Long> {
    @Query("select i.mission.id from Invitation i where i.id = :id")
    Optional<Long> rechercherMissionId(@Param("id") Long id);

    @Query("""
        select distinct i.mission.id from Invitation i
        where i.mission.statut = com.guideme.ms4missionsoffers.domain.StatutMission.OUVERTE
          and i.statut in (com.guideme.ms4missionsoffers.domain.StatutInvitation.EN_ATTENTE,
                           com.guideme.ms4missionsoffers.domain.StatutInvitation.EN_NEGOCIATION)
          and (i.dateExpiration is null or i.dateExpiration <= :maintenant or i.rappelLe <= :maintenant)
        """)
    List<Long> missionsAEvaluer(@Param("maintenant") Instant maintenant);

    boolean existsByMissionId(Long missionId);
    long countByMissionIdAndTypeProfessionnelAndStatut(Long missionId, TypePrestation type, StatutInvitation statut);

    boolean existsByMissionIdAndPrestataireId(Long missionId, Long prestataireId);

    long countByMissionIdAndStatut(Long missionId, StatutInvitation statut);

    List<Invitation> findByMissionIdOrderById(Long missionId);

    List<Invitation> findByPrestataireIdOrderByIdDesc(Long prestataireId);
}
