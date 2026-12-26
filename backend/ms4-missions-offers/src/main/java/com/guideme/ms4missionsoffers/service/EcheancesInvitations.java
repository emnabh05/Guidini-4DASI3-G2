package com.guideme.ms4missionsoffers.service;

import com.guideme.ms4missionsoffers.domain.Invitation;
import com.guideme.ms4missionsoffers.domain.StatutInvitation;
import com.guideme.ms4missionsoffers.domain.StatutMission;
import com.guideme.ms4missionsoffers.messaging.MissionEvenements;
import com.guideme.ms4missionsoffers.messaging.MissionEventType;
import com.guideme.ms4missionsoffers.repository.InvitationRepository;
import com.guideme.ms4missionsoffers.repository.MissionRepository;
import java.time.Clock;
import java.time.Instant;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
public class EcheancesInvitations {
    private final Clock horloge;
    private final InvitationRepository invitations;
    private final MissionRepository missions;
    private final MissionEvenements evenements;
    private final TransactionTemplate transaction;

    public EcheancesInvitations(Clock horloge, InvitationRepository invitations, MissionRepository missions,
                                MissionEvenements evenements, TransactionTemplate transaction) {
        this.horloge = horloge;
        this.invitations = invitations;
        this.missions = missions;
        this.evenements = evenements;
        this.transaction = transaction;
    }

    public static class DelaiDepasse extends IllegalStateException {
        DelaiDepasse() { super("Le délai de réponse est dépassé."); }
    }

    // Tous les changements de statut sont sérialisés par le verrou de la mission.
    public Instant verifier(Invitation invitation) {
        Instant maintenant = horloge.instant();
        if (expirerSiNecessaire(invitation, maintenant)) throw new DelaiDepasse();
        return maintenant;
    }

    boolean expirerSiNecessaire(Invitation i, Instant maintenant) {
        if (i.getStatut() == StatutInvitation.EXPIREE) return true;
        if (!i.aRepondre()) return false;
        i.initialiserAncienDelai();
        if (!i.estEchue(maintenant)) return false;
        i.expirer();
        var mission = i.getMission();
        for (Long destinataire : java.util.List.of(mission.getCreateurId(), i.getPrestataireId())) {
            evenements.ajouter(i.spontanee() ? MissionEventType.CANDIDATURE_EXPIRED : MissionEventType.INVITATION_EXPIRED, mission, i, null, destinataire);
        }
        return true;
    }

    @Scheduled(fixedDelay = 60000)
    public void rappelerMissions() {
        Instant maintenant = horloge.instant();
        var jour = maintenant.atZone(java.time.ZoneId.of("Africa/Tunis")).toLocalDate();
        for (Long id : invitations.missionsARappeler(jour, jour.plusDays(1), maintenant)) {
            transaction.executeWithoutResult(tx -> {
                var mission = missions.verrouiller(id).orElse(null);
                if (mission == null || (mission.getStatut() != StatutMission.OUVERTE
                        && mission.getStatut() != StatutMission.ATTRIBUEE)) return;
                for (Invitation i : invitations.findByMissionIdOrderById(id)) {
                    if (i.rappelerMission(maintenant)) {
                        evenements.ajouter(MissionEventType.MISSION_REMINDER, mission, i, null, i.getPrestataireId());
                    }
                }
            });
        }
    }

    @Scheduled(fixedDelayString = "${ms4.expiration.interval-ms:5000}")
    public void traiter() {
        for (Long missionId : invitations.missionsAEvaluer(horloge.instant())) {
            transaction.executeWithoutResult(tx -> {
                var mission = missions.verrouiller(missionId).orElse(null);
                if (mission == null || mission.getStatut() != StatutMission.OUVERTE) return;
                Instant maintenant = horloge.instant();
                for (Invitation i : invitations.findByMissionIdOrderById(missionId)) {
                    if (!expirerSiNecessaire(i, maintenant) && i.prendreRappel(maintenant)) {
                        Long destinataire = i.attendAgence() ? mission.getCreateurId() : i.getPrestataireId();
                        evenements.ajouter(i.spontanee() ? MissionEventType.CANDIDATURE_EXPIRING_SOON : MissionEventType.INVITATION_EXPIRING_SOON, mission, i, null, destinataire);
                    }
                }
            });
        }
    }
}
