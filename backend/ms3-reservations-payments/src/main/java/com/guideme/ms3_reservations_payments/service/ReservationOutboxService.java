package com.guideme.ms3_reservations_payments.service;

import com.guideme.ms3_reservations_payments.entity.ReservationOutboxEvent;
import com.guideme.ms3_reservations_payments.entity.StatutOutbox;
import com.guideme.ms3_reservations_payments.repository.ReservationOutboxRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.List;

@Service
@RequiredArgsConstructor
public class ReservationOutboxService {

    private final ReservationOutboxRepository repository;

    @Transactional
    public void enregistrer(ReservationOutboxEvent event) {
        // Une seule ligne par réservation et par type : le règlement en espèces republie la ligne existante.
        ReservationOutboxEvent existant = repository
                .findByIdReservationAndTypeEvenement(event.getIdReservation(), event.getTypeEvenement()).orElse(null);
        if (existant == null) {
            repository.save(event);
        } else {
            existant.republier(event);
            repository.save(existant);
        }
    }

    @Transactional(readOnly = true)
    public List<ReservationOutboxEvent> evenementsAEnvoyer(int tailleLot) {
        return repository.findByStatutAndNextTentativeAtLessThanEqualOrderByCreatedAtAsc(
                StatutOutbox.EN_ATTENTE, LocalDateTime.now(), PageRequest.of(0, tailleLot));
    }

    @Transactional
    public void marquerPublie(Long id) {
        repository.findById(id).ifPresent(event -> event.marquerPublie(LocalDateTime.now()));
    }

    @Transactional
    public void reporterApresEchec(Long id, Throwable erreur) {
        repository.findById(id).ifPresent(event -> {
            int prochaineTentative = event.getNombreTentatives() + 1;
            long delaiSecondes = Math.min(300, 5L << Math.min(prochaineTentative - 1, 6));
            String message = erreur.getMessage() == null ? erreur.getClass().getSimpleName() : erreur.getMessage();
            event.reporterApresEchec(message, LocalDateTime.now().plusSeconds(delaiSecondes));
        });
    }
}
