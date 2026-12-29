package com.guideme.ms4missionsoffers.service;

import com.guideme.ms4missionsoffers.domain.*;
import com.guideme.ms4missionsoffers.messaging.MissionEvenements;
import com.guideme.ms4missionsoffers.messaging.MissionEventType;
import com.guideme.ms4missionsoffers.repository.InvitationRepository;
import com.guideme.ms4missionsoffers.exception.RessourceIntrouvableException;
import java.time.*;
import java.util.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
public class PlanningService {
    public record Periode(Long id, LocalDate debut, LocalDate fin, String motif) {}
    private final JdbcTemplate sql;
    private final InvitationRepository invitations;
    private final MissionEvenements evenements;
    private final EcheancesInvitations echeances;
    private final Clock horloge;

    public PlanningService(JdbcTemplate sql, InvitationRepository invitations, MissionEvenements evenements,
                           EcheancesInvitations echeances, Clock horloge) {
        this.sql = sql;
        this.invitations = invitations;
        this.evenements = evenements;
        this.echeances = echeances;
        this.horloge = horloge;
    }

    // H2 conserve le verrou d'écriture jusqu'au commit, même pour un premier engagement.
    void verrouiller(long pro) {
        sql.update("MERGE INTO planning_verrous (professionnel) KEY(professionnel) VALUES (?)", pro);
    }

    private void dates(LocalDate debut, LocalDate fin) {
        if (debut == null || fin == null || fin.isBefore(debut))
            throw new IllegalArgumentException("Période invalide.");
    }

    public List<Periode> absences(long pro) {
        return sql.query("select * from indisponibilites where professionnel=? order by debut",
                (r,n) -> new Periode(r.getLong("id"), r.getObject("debut", LocalDate.class),
                        r.getObject("fin", LocalDate.class), r.getString("motif")), pro);
    }

    public Set<Long> occupes(LocalDate debut, LocalDate fin) {
        dates(debut, fin);
        Set<Long> ids = new HashSet<>(invitations.retenus(debut, fin));
        ids.addAll(sql.queryForList("select distinct professionnel from indisponibilites where debut<=? and fin>=?",
                Long.class, fin, debut));
        ids.addAll(sql.queryForList("select chauffeur from vehicules group by chauffeur having count(case when disponible then 1 end)=0", Long.class));
        return ids;
    }

    void exigerLibre(Long pro, Mission mission) {
        verrouiller(pro);
        if (occupes(mission.getDateDebut(), mission.getDateFin()).contains(pro))
            throw new IllegalStateException("Professionnel indisponible sur ces dates.");
    }

    @Transactional
    public void ajouter(long pro, Periode periode) {
        dates(periode.debut(), periode.fin());
        if (periode.debut().isBefore(LocalDate.ofInstant(horloge.instant(), ZoneId.of("Africa/Tunis"))))
            throw new IllegalArgumentException("La date de début est passée.");
        if (periode.motif() == null || periode.motif().isBlank() || periode.motif().length() > 120)
            throw new IllegalArgumentException("Précisez un motif de 120 caractères maximum.");
        verrouiller(pro);
        if (invitations.retenus(periode.debut(), periode.fin()).contains(pro)
                || absences(pro).stream().anyMatch(a -> !a.debut().isAfter(periode.fin()) && !a.fin().isBefore(periode.debut())))
            throw new IllegalStateException("Une indisponibilité ou une mission confirmée couvre déjà ces dates.");
        sql.update("insert into indisponibilites(professionnel,debut,fin,motif) values(?,?,?,?)",
                pro, periode.debut(), periode.fin(), periode.motif().strip());
        cloturerConflits(pro, periode.debut(), periode.fin());
    }

    void cloturerConflits(long pro, LocalDate debut, LocalDate fin) {
        for (Invitation i : invitations.chevauchements(pro, debut, fin)) {
            if (!i.enCourse() || echeances.expirerSiNecessaire(i, horloge.instant())) continue;
            i.cloturer(StatutInvitation.ANNULEE);
            Mission mission = i.getMission();
            for (Long destinataire : List.of(mission.getCreateurId(), pro))
                evenements.ajouter(MissionEventType.PLANNING_CONFLICT, mission, i, null, destinataire);
        }
    }

    @Transactional
    public void retirer(long pro, long id) {
        verrouiller(pro);
        if (sql.update("delete from indisponibilites where id=? and professionnel=?", id, pro) == 0)
            throw new RessourceIntrouvableException("Indisponibilité introuvable.");
    }
}
