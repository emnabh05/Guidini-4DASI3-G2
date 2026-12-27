package com.guideme.ms4missionsoffers.service;

import com.guideme.ms4missionsoffers.domain.Invitation;
import com.guideme.ms4missionsoffers.domain.Invitation.Origine;
import com.guideme.ms4missionsoffers.domain.Echange;
import com.guideme.ms4missionsoffers.domain.Tarif;
import com.guideme.ms4missionsoffers.web.dto.NegociationDemande;
import com.guideme.ms4missionsoffers.client.Ms1ProfessionnelsClient;
import feign.FeignException;
import com.guideme.ms4missionsoffers.web.dto.InvitationDemande;
import com.guideme.ms4missionsoffers.web.dto.CandidatureDemande;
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
    private final java.time.Clock horloge;
    private final EcheancesInvitations echeances;
    private final PlanningService planning;
    private final InvitationRepository repository;
    private final MissionService missionService;
    private final OffrePrestationService offreService;
    private final MissionEvenements evenements;
    private final Ms1ProfessionnelsClient professionnels;

    public InvitationService(InvitationRepository repository, MissionService missionService,
                             OffrePrestationService offreService, MissionEvenements evenements,
                             Ms1ProfessionnelsClient professionnels, java.time.Clock horloge, EcheancesInvitations echeances, PlanningService planning) {
        this.planning = planning;
        this.horloge = horloge;
        this.echeances = echeances;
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
    public Invitation postuler(Long missionId, Long id, TypePrestation type, CandidatureDemande saisie) {
        Tarif.verifier(saisie.tarif());
        if (saisie.motivation() == null || saisie.motivation().isBlank() || saisie.motivation().length() > 2000)
            throw new IllegalArgumentException("Indiquez une motivation de 1 à 2 000 caractères.");
        Mission mission = missionOuverte(missionId);
        if (mission.getCreateurId().equals(id) || mission.placesPour(type) <=
                repository.countByMissionIdAndTypeProfessionnelAndStatut(missionId, type, StatutInvitation.RETENUE))
            throw new IllegalStateException("Aucune place ouverte pour votre métier.");
        if (repository.existsByMissionIdAndPrestataireId(missionId, id))
            throw new IllegalStateException("Vous avez déjà une invitation ou une candidature pour cette mission.");
        var profil = candidatDisponible(mission, id, type);
        planning.exigerLibre(id, mission);
        String nom = (profil.prenom() + " " + profil.nom()).strip();
        Invitation dossier = repository.save(Invitation.candidature(mission, id, type, nom,
                saisie.motivation().strip(), saisie.tarif(), horloge.instant()));
        evenements.ajouter(MissionEventType.CANDIDATURE_SENT, mission, dossier, id, mission.getCreateurId());
        return dossier;
    }

    private Ms1ProfessionnelsClient.Professionnel candidatDisponible(Mission mission, Long id, TypePrestation type) {
        try {
            return professionnels.rechercher(type.name(), mission.getLangue().strip(), null).stream()
                    .filter(p -> id.equals(p.idUtilisateur()) && type.name().equals(p.typeProfessionnel())
                            && "DISPONIBLE".equals(p.disponibilite()))
                    .findFirst().orElseThrow(() -> new IllegalStateException(
                            "Vérifiez votre disponibilité et la langue demandée dans votre profil."));
        } catch (FeignException erreur) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Annuaire MS1 indisponible.");
        }
    }

    @Transactional
    public Invitation creer(Long missionId, InvitationDemande saisie) {
        Mission mission = missionOuverte(missionId);
        return inviter(mission, saisie.prestataireId(), null, saisie.message(), null);
    }

    @Transactional
    public Invitation creerDepuisOffre(Long missionId, Long offreId, BigDecimal tarif) {
        Mission mission = missionOuverte(missionId);
        OffrePrestation offre = offreService.rechercher(offreId);
        if (offreService.compatibles(mission).stream().noneMatch(candidate -> candidate.getId().equals(offreId))) {
            throw new IllegalStateException("Cette offre ne correspond pas aux besoins de la mission.");
        }
        BigDecimal prix = tarif == null ? offre.getTarifPropose() : tarif;
        Tarif.verifier(prix);
        return inviter(mission, offre.getPrestataireId(), offre, null, prix);
    }

    private Invitation inviter(Mission mission, Long professionnel, OffrePrestation offre, String message, BigDecimal prix) {
        if (professionnel == null || professionnel <= 0) {
            throw new IllegalArgumentException("Le professionnel est obligatoire.");
        }
        if (repository.existsByMissionIdAndPrestataireId(mission.getId(), professionnel)) {
            throw new IllegalStateException("Ce professionnel a déjà été invité.");
        }
        TypePrestation type = typeProfessionnel(mission, professionnel);
        if (type == null || (offre != null && type != offre.getTypePrestation())) {
            throw new IllegalArgumentException("Le compte doit exister, être actif et correspondre au type de la mission.");
        }
        planning.exigerLibre(professionnel, mission);
        return enregistrerInvitation(mission, professionnel, type, message,
                offre == null ? Origine.MANUELLE : Origine.DEPUIS_OFFRE, offre, prix);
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
        var compatibles = offreService.compatibles(mission);
        compatibles.stream().map(OffrePrestation::getPrestataireId).distinct().sorted().forEach(planning::verrouiller);
        var occupes = planning.occupes(mission.getDateDebut(), mission.getDateFin());
        for (OffrePrestation offre : compatibles) {
            if (occupes.contains(offre.getPrestataireId())) continue;
            Long id = offre.getPrestataireId();
            if (repository.existsByMissionIdAndPrestataireId(missionId, id)) continue;
            TypePrestation type = typeProfessionnel(mission, id);
            if (type == offre.getTypePrestation()) {
                invitations.add(enregistrerInvitation(mission, id, type, "Une mission correspond à ton offre.",
                        Origine.AUTOMATIQUE, offre, null));
            }
        }
        return invitations;
    }

    private Invitation enregistrerInvitation(Mission mission, Long professionnelId, TypePrestation type, String message,
                                               Origine origine, OffrePrestation offre, BigDecimal prix) {
        Invitation invitation = repository.save(new Invitation(mission, professionnelId, type, message, horloge.instant(),
                origine, offre == null ? null : offre.getId(), prix));
        evenements.ajouter(MissionEventType.INVITATION_SENT, mission, invitation,
                mission.getCreateurId(), professionnelId);
        return invitation;
    }

    private TypePrestation typeProfessionnel(Mission mission, Long id) {
        try {
            var compte = professionnels.consulterCompte(id);
            if (compte == null || !"ACTIF".equals(compte.statut())) return null;
            for (TypePrestation type : TypePrestation.values()) {
                if (type.name().equals(compte.role()) && mission.placesPour(type) >
                    repository.countByMissionIdAndTypeProfessionnelAndStatut(mission.getId(), type, StatutInvitation.RETENUE)) return type;
            }
            return null;
        } catch (FeignException.NotFound erreur) {
            return null;
        } catch (FeignException erreur) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "Le service MS1 est indisponible.");
        }
    }

    @Transactional(noRollbackFor = EcheancesInvitations.DelaiDepasse.class)
    public Invitation negocier(Long id, boolean agence, NegociationDemande demande) {
        Mission mission = missionOuvertePourInvitation(id);
        Invitation invitation = rechercher(id);
        var maintenant = echeances.verifier(invitation);
        if (demande.action() == null || demande.revision() == null) {
            throw new IllegalArgumentException("Action et révision requises.");
        }
        if (demande.revision() != invitation.getHistorique().size()) {
            throw new IllegalStateException("Le tarif a évolué. Consultez la dernière proposition.");
        }
        StatutInvitation statut = invitation.getStatut();
        boolean retrait = demande.action() == Echange.Action.RETIRER;
        if (retrait) {
            if (agence || (statut != StatutInvitation.EN_NEGOCIATION && statut != StatutInvitation.ACCEPTEE)) {
                throw new IllegalStateException("Retrait impossible.");
            }
        } else if ((statut != StatutInvitation.EN_ATTENTE && statut != StatutInvitation.EN_NEGOCIATION)
                || invitation.attendAgence() != agence) {
            throw new IllegalStateException("La discussion est close ou en attente de votre interlocuteur.");
        }
        Long auteur = agence ? mission.getCreateurId() : invitation.getPrestataireId();
        Long destinataire = agence ? invitation.getPrestataireId() : mission.getCreateurId();
        BigDecimal prix = invitation.getTarifPropose();
        if (demande.action() != Echange.Action.PROPOSER && demande.montant() != null) {
            throw new IllegalArgumentException("Seule une proposition peut indiquer un nouveau prix.");
        }
        MissionEventType evenement = switch (demande.action()) {
            case PROPOSER -> {
                Tarif.verifier(demande.montant());
                if (prix != null && prix.compareTo(demande.montant()) == 0) {
                    throw new IllegalArgumentException("Ce tarif est déjà proposé. Vous pouvez l’accepter.");
                }
                prix = demande.montant();
                yield MissionEventType.PRICE_PROPOSED;
            }
            case ACCEPTER -> {
                if (prix == null) throw new IllegalStateException("Aucun tarif à accepter.");
                yield agence ? MissionEventType.PRICE_ACCEPTED : MissionEventType.INVITATION_ACCEPTED;
            }
            case REFUSER -> agence ? MissionEventType.PRICE_REFUSED : MissionEventType.INVITATION_REFUSED;
            case RETIRER -> MissionEventType.CANDIDATURE_WITHDRAWN;
        };
        invitation.enregistrer(demande.action(), auteur, prix, maintenant);
        if ((invitation.depuisOffre() || invitation.spontanee()) && demande.action() == Echange.Action.ACCEPTER) {
            return confirmer(mission, invitation);
        }
        if (invitation.spontanee() && demande.action() == Echange.Action.REFUSER)
            evenement = MissionEventType.CANDIDATURE_REFUSED;
        evenements.ajouter(evenement, mission, invitation, auteur, destinataire);
        return invitation;
    }

    @Transactional(noRollbackFor = EcheancesInvitations.DelaiDepasse.class)
    public Invitation repondre(Long id, ReponseInvitationDemande saisie) {
        Mission mission = missionOuvertePourInvitation(id);
        Invitation invitation = rechercher(id);
        exigerEnAttente(invitation);
        // Compatibilité avec les clients qui répondent aux invitations sans budget.
        if (invitation.getTarifInitial() != null) {
            throw new IllegalStateException("Utilisez la négociation pour répondre à une offre chiffrée.");
        }
        StatutInvitation statut = saisie.statut();
        BigDecimal tarif = saisie.tarifPropose();
        if (statut == StatutInvitation.ACCEPTEE && tarif != null && tarif.signum() >= 0) {
            Tarif.verifier(tarif);
            invitation.repondre(statut, tarif);
        } else if (statut == StatutInvitation.REFUSEE && tarif == null) {
            invitation.repondre(statut, null);
        } else {
            throw new IllegalArgumentException("Indique ACCEPTEE avec un tarif positif, ou REFUSEE sans tarif.");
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
        return confirmer(mission, invitation);
    }

    private Invitation confirmer(Mission mission, Invitation invitation) {
        if (!horloge.instant().isBefore(mission.debut())) {
            throw new IllegalStateException("La mission a déjà commencé.");
        }
        if (invitation.getStatut() != StatutInvitation.ACCEPTEE || invitation.getTarifPropose() == null) {
            throw new IllegalStateException("Seule une réponse acceptée avec un tarif peut être retenue.");
        }
        List<Invitation> candidatures = repository.findByMissionIdOrderById(mission.getId());
        List<Invitation> retenus = candidatures.stream().filter(i -> i.getStatut() == StatutInvitation.RETENUE).toList();
        TypePrestation type = invitation.getTypeProfessionnel();
        long dejaRetenus = retenus.stream().filter(i -> i.getTypeProfessionnel() == type).count();
        if (type == null || dejaRetenus >= mission.placesPour(type)) {
            throw new IllegalStateException("Aucune place disponible pour ce type de professionnel.");
        }
        if (invitation.spontanee()) candidatDisponible(mission, invitation.getPrestataireId(), type);
        planning.exigerLibre(invitation.getPrestataireId(), mission);
        invitation.retenir(horloge.instant());
        planning.cloturerConflits(invitation.getPrestataireId(), mission.getDateDebut(), mission.getDateFin());
        if (retenus.size() + 1 == mission.getNombreProfessionnels()) {
            mission.changerStatut(StatutMission.ATTRIBUEE);
        }
        if (dejaRetenus + 1 == mission.placesPour(type)) {
            for (Invitation autre : candidatures) {
                if (autre.getTypeProfessionnel() == type && autre.enCourse()
                        && !echeances.expirerSiNecessaire(autre, horloge.instant())) {
                    autre.cloturer(StatutInvitation.NON_RETENUE);
                    evenements.ajouter(MissionEventType.PROFESSIONAL_NOT_SELECTED, mission, autre,
                            mission.getCreateurId(), autre.getPrestataireId());
                }
            }
        }
        if (invitation.depuisOffre() || invitation.spontanee()) {
            evenements.ajouter(MissionEventType.MISSION_CONFIRMED, mission, invitation,
                    invitation.getPrestataireId(), mission.getCreateurId());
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
        echeances.verifier(invitation);
        if (invitation.getStatut() != StatutInvitation.EN_ATTENTE) {
            throw new IllegalStateException("L’invitation a déjà été traitée.");
        }
    }

    @Transactional(noRollbackFor = EcheancesInvitations.DelaiDepasse.class)
    public Invitation modifier(Long id, ModificationInvitationDemande saisie) {
        missionOuvertePourInvitation(id);
        Invitation entite = rechercher(id);
        exigerEnAttente(entite);
        entite.modifier(saisie.message());
        return entite;
    }

    @Transactional(noRollbackFor = EcheancesInvitations.DelaiDepasse.class)
    public void supprimer(Long id) {
        missionOuvertePourInvitation(id);
        Invitation invitation = rechercher(id);
        exigerEnAttente(invitation);
        repository.delete(invitation);
    }
}
