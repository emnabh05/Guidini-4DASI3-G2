package com.guideme.ms4missionsoffers.service;

import com.guideme.ms4missionsoffers.domain.Invitation;
import com.guideme.ms4missionsoffers.client.Ms1ProfessionnelsClient;
import feign.FeignException;
import com.guideme.ms4missionsoffers.web.dto.InvitationDemande;
import com.guideme.ms4missionsoffers.web.dto.ModificationInvitationDemande;
import com.guideme.ms4missionsoffers.web.dto.ReponseInvitationDemande;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;
import com.guideme.ms4missionsoffers.domain.Mission;
import com.guideme.ms4missionsoffers.domain.OffrePrestation;
import com.guideme.ms4missionsoffers.domain.StatutInvitation;
import com.guideme.ms4missionsoffers.domain.StatutMission;
import com.guideme.ms4missionsoffers.domain.TypePrestation;
import com.guideme.ms4missionsoffers.exception.RessourceIntrouvableException;
import com.guideme.ms4missionsoffers.messaging.MissionEvenements;
import com.guideme.ms4missionsoffers.messaging.MissionEventType;
import com.guideme.ms4missionsoffers.repository.InvitationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;

@Service
@Transactional(readOnly = true)
public class InvitationService {
    private final InvitationRepository repository;
    private final MissionService missionService;
    private final OffrePrestationService offreService;
    private final MissionEvenements evenements;
    private final Ms1ProfessionnelsClient professionnels;

    public InvitationService(InvitationRepository repository, MissionService missionService,
                             OffrePrestationService offreService, MissionEvenements evenements,
                             Ms1ProfessionnelsClient professionnels) {
        this.repository = repository;
        this.missionService = missionService;
        this.offreService = offreService;
        this.evenements = evenements;
        this.professionnels = professionnels;
    }

    public List<Invitation> lister() {
        return repository.findAll();
    }

    public Invitation rechercher(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new RessourceIntrouvableException("Invitation introuvable (id=" + id + ")"));
    }

    @Transactional
    public Invitation creer(Long missionId, InvitationDemande saisie) {
        Mission mission = missionOuverte(missionId);
        return inviter(mission, saisie.prestataireId(), null, saisie.message());
    }

    @Transactional
    public Invitation creerDepuisOffre(Long missionId, Long offreId) {
        Mission mission = missionOuverte(missionId);
        OffrePrestation offre = offreService.rechercher(offreId);
        if (offreService.compatibles(mission).stream().noneMatch(candidate -> candidate.getId().equals(offreId))) {
            throw new IllegalStateException("Cette offre ne correspond pas aux besoins de la mission.");
        }
        return inviter(mission, offre.getPrestataireId(), offre.getTypePrestation(), null);
    }

    private Invitation inviter(Mission mission, Long professionnel, TypePrestation typeOffre, String message) {
        if (professionnel == null || professionnel <= 0) {
            throw new IllegalArgumentException("Le professionnel est obligatoire.");
        }
        if (repository.existsByMissionIdAndPrestataireId(mission.getId(), professionnel)) {
            throw new IllegalStateException("Ce professionnel a déjà été invité.");
        }
        TypePrestation type = typeProfessionnel(mission, professionnel);
        if (type == null || (typeOffre != null && type != typeOffre)) {
            throw new IllegalArgumentException("Le compte doit exister, être actif et correspondre au type de la mission.");
        }
        return enregistrerInvitation(mission, professionnel, type, message);
    }

    public List<Invitation> parMission(Long missionId) {
        missionService.rechercher(missionId);
        return repository.findByMissionIdOrderById(missionId);
    }

    public List<Invitation> boiteDeReception(Long professionnelId) {
        return repository.findByPrestataireIdOrderByIdDesc(professionnelId);
    }

    @Transactional
    public List<Invitation> inviterAutomatiquement(Long missionId) {
        Mission mission = missionOuverte(missionId);
        List<Invitation> invitations = new ArrayList<>();
        for (OffrePrestation offre : offreService.compatibles(mission)) {
            Long id = offre.getPrestataireId();
            if (repository.existsByMissionIdAndPrestataireId(missionId, id)) continue;
            TypePrestation type = typeProfessionnel(mission, id);
            if (type == offre.getTypePrestation()) {
                invitations.add(enregistrerInvitation(mission, id, type, "Une mission correspond à ton offre."));
            }
        }
        return invitations;
    }

    private Invitation enregistrerInvitation(Mission mission, Long professionnelId, TypePrestation type, String message) {
        Invitation invitation = repository.save(new Invitation(mission, professionnelId, type, message));
        evenements.ajouter(MissionEventType.INVITATION_SENT, mission, invitation,
                mission.getCreateurId(), professionnelId);
        return invitation;
    }

    private TypePrestation typeProfessionnel(Mission mission, Long id) {
        try {
            var compte = professionnels.consulterCompte(id);
            if (compte == null || !"ACTIF".equals(compte.statut())) return null;
            for (TypePrestation type : TypePrestation.values()) {
                if (type.name().equals(compte.role()) && mission.placesPour(type) > 0) return type;
            }
            return null;
        } catch (FeignException.NotFound erreur) {
            return null;
        } catch (FeignException erreur) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Le service MS1 est indisponible.");
        }
    }

    @Transactional
    public Invitation repondre(Long id, ReponseInvitationDemande saisie) {
        Mission mission = missionOuvertePourInvitation(id);
        Invitation invitation = rechercher(id);
        exigerEnAttente(invitation);
        StatutInvitation statut = saisie.statut();
        BigDecimal tarif = saisie.tarifPropose();
        if (statut == StatutInvitation.ACCEPTEE && tarif != null && tarif.signum() >= 0) {
            invitation.repondre(statut, tarif);
        } else if (statut == StatutInvitation.REFUSEE && tarif == null) {
            invitation.repondre(statut, null);
        } else {
            throw new IllegalArgumentException("Indique ACCEPTEE avec un tarif positif ou nul, ou REFUSEE sans tarif.");
        }
        evenements.ajouter(statut == StatutInvitation.ACCEPTEE ? MissionEventType.INVITATION_ACCEPTED
                        : MissionEventType.INVITATION_REFUSED, mission, invitation,
                invitation.getPrestataireId(), mission.getCreateurId());
        return invitation;
    }

    @Transactional
    public Invitation selectionner(Long id) {
        Mission mission = missionOuvertePourInvitation(id);
        Invitation invitation = rechercher(id);
        if (invitation.getStatut() != StatutInvitation.ACCEPTEE || invitation.getTarifPropose() == null) {
            throw new IllegalStateException("Seule une réponse acceptée avec un tarif peut être retenue.");
        }
        List<Invitation> candidatures = repository.findByMissionIdOrderById(mission.getId());
        List<Invitation> retenus = candidatures.stream().filter(i -> i.getStatut() == StatutInvitation.RETENUE).toList();
        TypePrestation type = invitation.getTypeProfessionnel();
        if (type == null || retenus.stream().filter(i -> i.getTypeProfessionnel() == type).count() >= mission.placesPour(type)) {
            throw new IllegalStateException("Aucune place disponible pour ce type de professionnel.");
        }
        invitation.repondre(StatutInvitation.RETENUE, invitation.getTarifPropose());
        if (retenus.size() + 1 == mission.getNombreProfessionnels()) {
            mission.changerStatut(StatutMission.ATTRIBUEE);
            candidatures.stream()
                    .filter(i -> i.getStatut() == StatutInvitation.ACCEPTEE || i.getStatut() == StatutInvitation.EN_ATTENTE)
                    .forEach(i -> evenements.ajouter(MissionEventType.PROFESSIONAL_NOT_SELECTED, mission, i,
                            mission.getCreateurId(), i.getPrestataireId()));
        }
        evenements.ajouter(MissionEventType.PROFESSIONAL_SELECTED, mission, invitation,
                mission.getCreateurId(), invitation.getPrestataireId());
        return invitation;
    }

    private Mission missionOuverte(Long id) {
        Mission mission = missionService.verrouiller(id);
        missionService.exigerStatut(mission, StatutMission.OUVERTE, "La mission doit être publiée et ouverte.");
        return mission;
    }

    private Mission missionOuvertePourInvitation(Long id) {
        Long missionId = repository.rechercherMissionId(id)
                .orElseThrow(() -> new RessourceIntrouvableException("Invitation introuvable (id=" + id + ")"));
        return missionOuverte(missionId);
    }

    private void exigerEnAttente(Invitation invitation) {
        if (invitation.getStatut() != StatutInvitation.EN_ATTENTE) {
            throw new IllegalStateException("L’invitation a déjà été traitée.");
        }
    }

    @Transactional
    public Invitation modifier(Long id, ModificationInvitationDemande saisie) {
        missionOuvertePourInvitation(id);
        Invitation entite = rechercher(id);
        exigerEnAttente(entite);
        entite.modifier(saisie.message());
        return entite;
    }

    @Transactional
    public void supprimer(Long id) {
        missionOuvertePourInvitation(id);
        Invitation invitation = rechercher(id);
        exigerEnAttente(invitation);
        repository.delete(invitation);
    }
}
