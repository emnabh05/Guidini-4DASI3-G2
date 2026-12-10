package com.guideme.ms4missionsoffers.service;

import com.guideme.ms4missionsoffers.domain.Mission;
import com.guideme.ms4missionsoffers.domain.StatutMission;
import com.guideme.ms4missionsoffers.domain.StatutInvitation;
import com.guideme.ms4missionsoffers.messaging.MissionEvenements;
import com.guideme.ms4missionsoffers.messaging.MissionEventType;
import com.guideme.ms4missionsoffers.exception.RessourceIntrouvableException;
import com.guideme.ms4missionsoffers.repository.InvitationRepository;
import com.guideme.ms4missionsoffers.repository.MissionRepository;
import com.guideme.ms4missionsoffers.web.dto.MissionDemande;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional(readOnly = true)
public class MissionService {
    private final MissionRepository repository;
    private final InvitationRepository invitationRepository;
    private final MissionEvenements evenements;

    public MissionService(MissionRepository repository, InvitationRepository invitationRepository,
                          MissionEvenements evenements) {
        this.repository = repository;
        this.invitationRepository = invitationRepository;
        this.evenements = evenements;
    }

    public List<Mission> lister() {
        return repository.findAll();
    }

    public Mission rechercher(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new RessourceIntrouvableException("Mission introuvable (id=" + id + ")"));
    }

    @Transactional
    public Mission creer(MissionDemande saisie, long createurId) {
        valider(saisie);
        Mission mission = new Mission(createurId, saisie.titre(), saisie.description(),
                saisie.lieu(), saisie.dateDebut(), saisie.dateFin());
        mission.definirBesoins(saisie.langue(), saisie.typePrestation(), saisie.nombreProfessionnels());
        return repository.save(mission);
    }

    @Transactional
    public Mission modifier(Long id, MissionDemande saisie) {
        valider(saisie);
        Mission entite = verrouiller(id);
        boolean modifiable = entite.getStatut() == StatutMission.BROUILLON
                || (entite.getStatut() == StatutMission.OUVERTE && !invitationRepository.existsByMissionId(id));
        if (!modifiable) {
            throw new IllegalStateException("La mission ne peut plus être modifiée après l’envoi des invitations.");
        }
        entite.modifier(saisie.titre(), saisie.description(), saisie.lieu(), saisie.dateDebut(), saisie.dateFin());
        entite.definirBesoins(saisie.langue(), saisie.typePrestation(), saisie.nombreProfessionnels());
        return entite;
    }

    @Transactional
    public void supprimer(Long id) {
        Mission mission = verrouiller(id);
        exigerStatut(mission, StatutMission.BROUILLON, "Seul un brouillon peut être supprimé.");
        repository.delete(mission);
    }

    @Transactional
    public Mission publier(Long id) {
        Mission mission = verrouiller(id);
        exigerStatut(mission, StatutMission.BROUILLON, "Seul un brouillon peut être publié.");
        valider(new MissionDemande(mission.getTitre(), mission.getDescription(), mission.getLieu(),
                mission.getDateDebut(), mission.getDateFin(), mission.getLangue(),
                mission.getTypePrestation(), mission.getNombreProfessionnels()));
        mission.changerStatut(StatutMission.OUVERTE);
        return mission;
    }

    @Transactional
    public Mission annuler(Long id) {
        Mission mission = verrouiller(id);
        if (mission.getStatut() == StatutMission.TERMINEE || mission.getStatut() == StatutMission.ANNULEE) {
            throw new IllegalStateException("Cette mission ne peut plus être annulée.");
        }
        boolean etaitAttribuee = mission.getStatut() == StatutMission.ATTRIBUEE;
        mission.changerStatut(StatutMission.ANNULEE);
        invitationRepository.findByMissionIdOrderById(id).stream()
                .filter(i -> i.getStatut() != StatutInvitation.REFUSEE && i.getStatut() != StatutInvitation.ANNULEE)
                .filter(i -> !etaitAttribuee || i.getStatut() == StatutInvitation.RETENUE)
                .forEach(i -> evenements.ajouter(MissionEventType.MISSION_CANCELLED, mission, i,
                        mission.getCreateurId(), i.getPrestataireId()));
        return mission;
    }

    @Transactional
    public Mission terminer(Long id) {
        Mission mission = verrouiller(id);
        exigerStatut(mission, StatutMission.ATTRIBUEE, "La mission doit être attribuée pour être terminée.");
        mission.changerStatut(StatutMission.TERMINEE);
        invitationRepository.findByMissionIdOrderById(id).stream()
                .filter(i -> i.getStatut() == StatutInvitation.RETENUE)
                .forEach(i -> evenements.ajouter(MissionEventType.MISSION_STATUS_CHANGED, mission, i,
                        mission.getCreateurId(), i.getPrestataireId()));
        return mission;
    }

    Mission verrouiller(Long id) {
        return repository.verrouiller(id)
                .orElseThrow(() -> new RessourceIntrouvableException("Mission introuvable (id=" + id + ")"));
    }

    void exigerStatut(Mission mission, StatutMission statut, String message) {
        if (mission.getStatut() != statut) {
            throw new IllegalStateException(message);
        }
    }

    private void valider(MissionDemande saisie) {
        if (saisie.typePrestation() == null
                || saisie.nombreProfessionnels() == null || saisie.nombreProfessionnels() <= 0
                || saisie.langue() == null || saisie.langue().isBlank()
                || saisie.titre() == null || saisie.titre().isBlank()
                || saisie.description() == null || saisie.description().isBlank()
                || saisie.lieu() == null || saisie.lieu().isBlank()) {
            throw new IllegalArgumentException("Renseigne le titre, la description, le lieu, la langue, le type et le nombre de professionnels.");
        }
        if (saisie.dateDebut() == null || saisie.dateFin() == null
                || saisie.dateFin().isBefore(saisie.dateDebut())) {
            throw new IllegalArgumentException("Les dates de la mission sont invalides.");
        }
    }

}
