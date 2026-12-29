package com.guideme.ms3_reservations_payments.service;

import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.repository.ReservationRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.LocalDateTime;
import java.util.LinkedHashSet;

@Component
@RequiredArgsConstructor
@Slf4j
public class ExpirationScheduler {
    private final ReservationService reservationService;
    private final ReservationRepository reservationRepository;
    private final TraitementEcheancePaiementService traitementEcheance;

    @Scheduled(fixedRate = 60000)
    public void expirerReservations() {
        int nombre = reservationService.expirerReservationsNonPayees();
        if (nombre > 0) log.info("{} réservation(s) non payée(s) expirée(s)", nombre);
        LocalDateTime maintenant = LocalDateTime.now();
        var idsEspeces = new LinkedHashSet<Long>();
        reservationRepository.findByStatutAndDateLimitePaiementLessThanEqual(
                StatutReservation.CONFIRMEE, maintenant).forEach(r -> idsEspeces.add(r.getIdReservation()));
        idsEspeces.forEach(id -> traiterIndependamment(id, maintenant, true));

        var idsPrelevements = new LinkedHashSet<Long>();
        reservationRepository.findByStatutAndDatePrelevementLessThanEqual(
                StatutReservation.CONFIRMEE, maintenant).forEach(r -> idsPrelevements.add(r.getIdReservation()));
        idsPrelevements.forEach(id -> traiterIndependamment(id, maintenant, false));
    }

    private void traiterIndependamment(Long id, LocalDateTime maintenant, boolean especes) {
        try {
            if (especes) traitementEcheance.traiterEspeces(id, maintenant);
            else traitementEcheance.traiterPrelevement(id, maintenant);
        } catch (Exception ex) {
            log.error("Erreur de traitement d'échéance pour la réservation {}", id, ex);
        }
    }
}
