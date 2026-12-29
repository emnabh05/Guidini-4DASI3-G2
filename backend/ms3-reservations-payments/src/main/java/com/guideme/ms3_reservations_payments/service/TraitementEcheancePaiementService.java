package com.guideme.ms3_reservations_payments.service;

import com.guideme.ms3_reservations_payments.entity.Paiement;
import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.enums.ModePaiement;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.messaging.ReservationEventPublisher;
import com.guideme.ms3_reservations_payments.repository.PaiementRepository;
import com.guideme.ms3_reservations_payments.repository.ReservationRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Comparator;
import java.util.List;

/** Une transaction indépendante par réservation, appelée par la boucle planifiée. */
@Service
@RequiredArgsConstructor
public class TraitementEcheancePaiementService {
    private final ReservationRepository reservationRepository;
    private final PaiementRepository paiementRepository;
    private final ReservationEventPublisher eventPublisher;

    @Transactional
    public void traiterEspeces(Long idReservation, LocalDateTime maintenant) {
        Reservation reservation = reservationRepository.findById(idReservation).orElse(null);
        if (reservation == null || reservation.getStatut() != StatutReservation.CONFIRMEE
                || reservation.getDateLimitePaiement() == null
                || reservation.getDateLimitePaiement().isAfter(maintenant)) return;
        List<Paiement> paiements = paiementRepository.findByIdReservation(idReservation);
        boolean especeDue = paiements.stream().anyMatch(p -> p.getMode() == ModePaiement.ESPECES
                && p.getStatut() == StatutPaiement.EN_ATTENTE);
        if (!especeDue) {
            reservation.setDateLimitePaiement(null);
            reservationRepository.save(reservation);
            return;
        }
        reservation.setMotifAnnulation("Paiement en espèces non reçu à temps");
        MachineEtatsReservation.reservation(reservation, StatutReservation.ANNULEE);
        reservation.setDateLimitePaiement(null);
        reservationRepository.save(reservation);
        Paiement dernier = paiements.stream().max(Comparator.comparing(Paiement::getDatePaiement,
                Comparator.nullsLast(Comparator.naturalOrder()))).orElse(null);
        eventPublisher.publierReservationAnnulee(reservation, dernier == null ? null : dernier.getStatut(), false);
    }

    @Transactional
    public void traiterPrelevement(Long idReservation, LocalDateTime maintenant) {
        Reservation reservation = reservationRepository.findById(idReservation).orElse(null);
        if (reservation == null || reservation.getStatut() != StatutReservation.CONFIRMEE
                || reservation.getDatePrelevement() == null
                || reservation.getDatePrelevement().isAfter(maintenant)) return;
        String cle = "prelevement-" + idReservation;
        if (paiementRepository.findByCleIdempotence(cle).isPresent()) {
            reservation.setDatePrelevement(null);
            reservationRepository.save(reservation);
            return;
        }
        List<Paiement> paiements = paiementRepository.findByIdReservation(idReservation);
        Paiement acompte = paiements.stream().filter(p -> p.isAcompte20()
                        && p.getStatut() == StatutPaiement.VALIDE)
                .max(Comparator.comparing(Paiement::getDatePaiement,
                        Comparator.nullsLast(Comparator.naturalOrder())))
                .orElse(null);
        if (acompte == null) {
            reservation.setDatePrelevement(null);
            reservationRepository.save(reservation);
            return;
        }
        BigDecimal dejaPaye = paiements.stream().filter(p -> p.getStatut() == StatutPaiement.VALIDE)
                .map(p -> p.getMontant().subtract(p.getMontantDon() == null ? BigDecimal.ZERO : p.getMontantDon())
                        .max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal especesEnAttente = paiements.stream().filter(p -> p.getMode() == ModePaiement.ESPECES
                        && p.getStatut() == StatutPaiement.EN_ATTENTE)
                .map(Paiement::getMontant).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal supplement = reservation.getMontantSupplementaireEnAttente() == null
                ? BigDecimal.ZERO : reservation.getMontantSupplementaireEnAttente();
        BigDecimal solde = reservation.getMontantTotal().subtract(dejaPaye).subtract(supplement)
                .subtract(especesEnAttente).max(BigDecimal.ZERO);
        if (solde.signum() > 0) {
            Paiement prelevement = Paiement.builder()
                    .idReservation(idReservation)
                    .montant(solde)
                    .arrondiAccepte(false)
                    .acompte20(false)
                    .montantDon(BigDecimal.ZERO.setScale(3))
                    .mode(acompte.getMode())
                    .marqueCarte(acompte.getMarqueCarte())
                    .quatreDerniersChiffres(acompte.getQuatreDerniersChiffres())
                    .cleIdempotence(cle)
                    .statut(StatutPaiement.VALIDE)
                    .build();
            paiementRepository.save(prelevement);
        }
        reservation.setDatePrelevement(null);
        reservationRepository.save(reservation);
    }
}
