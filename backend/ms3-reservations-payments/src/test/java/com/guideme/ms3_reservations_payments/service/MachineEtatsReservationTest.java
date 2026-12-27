package com.guideme.ms3_reservations_payments.service;

import com.guideme.ms3_reservations_payments.entity.Paiement;
import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.exception.ConflictException;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class MachineEtatsReservationTest {
    @Test
    void reservationAutoriseConfirmationEtAnnulationPuisRefuseTouteAutreTransition() {
        Reservation reservation = Reservation.builder().statut(StatutReservation.EN_ATTENTE_PAIEMENT).build();

        MachineEtatsReservation.reservation(reservation, StatutReservation.CONFIRMEE);
        MachineEtatsReservation.reservation(reservation, StatutReservation.ANNULEE);

        assertThat(reservation.getStatut()).isEqualTo(StatutReservation.ANNULEE);
        assertThatThrownBy(() -> MachineEtatsReservation.reservation(reservation, StatutReservation.CONFIRMEE))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void paiementAutoriseEchecPuisNouvelEssaiEtValidePuisRembourse() {
        Paiement paiement = Paiement.builder().statut(StatutPaiement.EN_ATTENTE).build();
        MachineEtatsReservation.paiement(paiement, StatutPaiement.ECHOUE);
        MachineEtatsReservation.paiement(paiement, StatutPaiement.EN_ATTENTE);
        MachineEtatsReservation.paiement(paiement, StatutPaiement.VALIDE);
        MachineEtatsReservation.paiement(paiement, StatutPaiement.REMBOURSE);
        assertThat(paiement.getStatut()).isEqualTo(StatutPaiement.REMBOURSE);
        assertThatThrownBy(() -> MachineEtatsReservation.paiement(paiement, StatutPaiement.VALIDE))
                .isInstanceOf(ConflictException.class);
    }
}
