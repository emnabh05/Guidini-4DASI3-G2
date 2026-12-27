package com.guideme.ms3_reservations_payments.service;

import com.guideme.ms3_reservations_payments.dto.PaiementRequest;
import com.guideme.ms3_reservations_payments.dto.PaiementResponse;
import com.guideme.ms3_reservations_payments.entity.Paiement;
import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.exception.ConflictException;
import com.guideme.ms3_reservations_payments.exception.ResourceNotFoundException;
import com.guideme.ms3_reservations_payments.repository.PaiementRepository;
import com.guideme.ms3_reservations_payments.repository.ReservationRepository;
import com.guideme.ms3_reservations_payments.client.Ms2CatalogueClient;
import com.guideme.ms3_reservations_payments.exception.ForbiddenException;
import java.time.LocalDateTime;
import java.util.UUID;
import com.guideme.ms3_reservations_payments.messaging.ReservationEventPublisher;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@RequiredArgsConstructor
public class PaiementService {

    private final PaiementRepository paiementRepository;
    private final ReservationRepository reservationRepository;
    private final ReservationEventPublisher eventPublisher;
    private final Ms2CatalogueClient ms2CatalogueClient;

    @Transactional
    public PaiementResponse effectuerPaiement(PaiementRequest req) {
        return effectuerPaiement(req, UUID.randomUUID().toString());
    }

    @Transactional
    public PaiementResponse effectuerPaiement(PaiementRequest req, String cleIdempotence) {
        String cle = cleIdempotence == null || cleIdempotence.isBlank()
                ? UUID.randomUUID().toString() : cleIdempotence.trim();
        Paiement dejaTraite = paiementRepository.findByCleIdempotence(cle).orElse(null);
        if (dejaTraite != null) {
            if (!dejaTraite.getIdReservation().equals(req.idReservation())) {
                throw new ConflictException("Cette clé d'idempotence est déjà utilisée pour une autre réservation.");
            }
            return PaiementResponse.from(dejaTraite);
        }
        Reservation reservation = reservationRepository.findById(req.idReservation())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Réservation " + req.idReservation() + " introuvable"));

        if (reservation.getStatut() != StatutReservation.EN_ATTENTE_PAIEMENT) {
            throw new ConflictException("Cette réservation est " + reservation.getStatut()
                    + " : le paiement n'est possible que pour une réservation EN_ATTENTE_PAIEMENT");
        }
        if (reservation.getDateExpiration() != null && LocalDateTime.now().isAfter(reservation.getDateExpiration())) {
            MachineEtatsReservation.reservation(reservation, StatutReservation.EXPIREE);
            reservationRepository.save(reservation);
            throw new ConflictException("Le délai de paiement est expiré. Recommence une réservation.");
        }
        if (paiementRepository.existsByIdReservationAndStatut(reservation.getIdReservation(),
                StatutPaiement.VALIDE)) {
            throw new ConflictException("Cette réservation est déjà payée");
        }

        Paiement precedent = paiementRepository.findFirstByIdReservationOrderByDatePaiementDesc(
                reservation.getIdReservation()).orElse(null);
        if (precedent != null && precedent.getStatut() == StatutPaiement.REMBOURSE) {
            throw new ConflictException("Paiement deja rembourse.");
        }
        if (precedent != null && precedent.getStatut() == StatutPaiement.EN_ATTENTE
                && precedent.getCleIdempotence() != null) {
            throw new ConflictException("Un paiement est déjà en cours pour cette réservation.");
        }
        Paiement paiement = precedent == null || precedent.getStatut() == StatutPaiement.ECHOUE
                ? Paiement.builder().idReservation(reservation.getIdReservation())
                    .montant(reservation.getMontantTotal()).statut(StatutPaiement.EN_ATTENTE).build()
                : precedent;
        paiement.setMode(req.mode());
        paiement.setMontant(reservation.getMontantTotal());
        paiement.setCleIdempotence(cle);
        if (req.mode() == com.guideme.ms3_reservations_payments.enums.ModePaiement.CARTE_BANCAIRE) {
            String numeroCarte = req.numeroCarte() == null ? "" : req.numeroCarte().replaceAll("\\D", "");
            if (!numeroCarte.isEmpty()) {
                paiement.setMarqueCarte(numeroCarte.startsWith("4") ? "VISA" : "MASTERCARD");
                paiement.setQuatreDerniersChiffres(numeroCarte.substring(Math.max(0, numeroCarte.length() - 4)));
            } else {
                paiement.setMarqueCarte(req.marqueCarte());
                paiement.setQuatreDerniersChiffres(req.quatreDerniersChiffres());
            }
        }
        // Un paiement sur place confirme la reservation, mais reste a regler.
        // Le CVV de démonstration 000 force un refus, même si un client omet le flag UI.
        if (req.simulationEchec() || "000".equals(req.cryptogramme())) {
            MachineEtatsReservation.paiement(paiement, StatutPaiement.ECHOUE);
            return PaiementResponse.from(paiementRepository.save(paiement));
        }
        if (req.mode() != com.guideme.ms3_reservations_payments.enums.ModePaiement.ESPECES) {
            MachineEtatsReservation.paiement(paiement, StatutPaiement.VALIDE);
        }
        paiement = paiementRepository.save(paiement);

        MachineEtatsReservation.reservation(reservation, StatutReservation.CONFIRMEE);
        reservationRepository.save(reservation);
        eventPublisher.publierReservationConfirmee(reservation, paiement.getStatut());

        return PaiementResponse.from(paiement);
    }

    @Transactional(readOnly = true)
    public PaiementResponse getPaiement(Long id) {
        return PaiementResponse.from(paiementRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Paiement " + id + " introuvable")));
    }

    @Transactional
    public PaiementResponse reglerEspeces(Long idPaiement, Long idPrestataire, boolean administrateur) {
        Paiement paiement = paiementRepository.findById(idPaiement)
                .orElseThrow(() -> new ResourceNotFoundException("Paiement " + idPaiement + " introuvable"));
        Reservation reservation = reservationRepository.findById(paiement.getIdReservation())
                .orElseThrow(() -> new ResourceNotFoundException("Réservation introuvable"));
        if (paiement.getMode() != com.guideme.ms3_reservations_payments.enums.ModePaiement.ESPECES
                || paiement.getStatut() != StatutPaiement.EN_ATTENTE
                || reservation.getStatut() != StatutReservation.CONFIRMEE) {
            throw new ConflictException("Seul un paiement en espèces en attente peut être réglé sur place.");
        }
        if (!administrateur && !proprietaireDe(reservation, idPrestataire)) {
            throw new ForbiddenException("Seul le prestataire de cette expérience peut confirmer le règlement.");
        }
        MachineEtatsReservation.paiement(paiement, StatutPaiement.VALIDE);
        paiementRepository.save(paiement);
        // MS7 déduplique la notification de réservation et crée uniquement celle du paiement.
        eventPublisher.publierReservationConfirmee(reservation, StatutPaiement.VALIDE);
        return PaiementResponse.from(paiement);
    }

    private boolean proprietaireDe(Reservation reservation, Long idPrestataire) {
        if (idPrestataire == null) return false;
        if (reservation.getTypeReservation() == com.guideme.ms3_reservations_payments.enums.TypeReservation.ACTIVITE) {
            return idPrestataire.equals(ms2CatalogueClient.getProduitPublie(reservation.getIdActivite()).proprietaireId());
        }
        return idPrestataire.equals(ms2CatalogueClient.getOffrePubliee(reservation.getIdOffre()).proprietaireId());
    }

    @Transactional(readOnly = true)
    public List<PaiementResponse> getPaiementsReservation(Long idReservation) {
        List<Paiement> paiements = paiementRepository.findByIdReservation(idReservation);
        if (paiements.isEmpty()) {
            throw new ResourceNotFoundException("Aucun paiement pour la réservation " + idReservation);
        }
        return paiements.stream().map(PaiementResponse::from).toList();
    }
}
