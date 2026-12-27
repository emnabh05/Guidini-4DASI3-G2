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

    @Query("""
        select distinct i.prestataireId from Invitation i
        where i.statut = com.guideme.ms4missionsoffers.domain.StatutInvitation.RETENUE
        and i.mission.statut in (com.guideme.ms4missionsoffers.domain.StatutMission.OUVERTE,
                                com.guideme.ms4missionsoffers.domain.StatutMission.ATTRIBUEE)
        and i.mission.dateDebut <= :fin and i.mission.dateFin >= :debut
        """)
    List<Long> retenus(java.time.LocalDate debut, java.time.LocalDate fin);

    @Query("""
        select i from Invitation i join fetch i.mission m where i.prestataireId = :pro
        and m.statut = com.guideme.ms4missionsoffers.domain.StatutMission.OUVERTE
        and m.dateDebut <= :fin and m.dateFin >= :debut
        """)
    List<Invitation> chevauchements(long pro, java.time.LocalDate debut, java.time.LocalDate fin);

    @Query("""
        select distinct m.id from Invitation i join i.mission m
        where i.statut = com.guideme.ms4missionsoffers.domain.StatutInvitation.RETENUE
          and i.rappelMissionLe is null and (i.retenueLe is null or i.retenueLe <= :limite)
          and m.statut in (com.guideme.ms4missionsoffers.domain.StatutMission.OUVERTE,
                           com.guideme.ms4missionsoffers.domain.StatutMission.ATTRIBUEE)
          and m.dateDebut between :jour and :demain
        """)
    List<Long> missionsARappeler(java.time.LocalDate jour, java.time.LocalDate demain, Instant limite);

    boolean existsByMissionId(Long missionId);
    long countByMissionIdAndTypeProfessionnelAndStatut(Long missionId, TypePrestation type, StatutInvitation statut);

    boolean existsByMissionIdAndPrestataireId(Long missionId, Long prestataireId);

    long countByMissionIdAndStatut(Long missionId, StatutInvitation statut);

    List<Invitation> findByMissionIdOrderById(Long missionId);

    List<Invitation> findByPrestataireIdOrderByIdDesc(Long prestataireId);
}
