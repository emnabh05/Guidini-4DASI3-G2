package com.guideme.ms3_reservations_payments.service;

import com.guideme.ms3_reservations_payments.entity.Paiement;
import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.enums.ModePaiement;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.messaging.ReservationEventPublisher;
import com.guideme.ms3_reservations_payments.repository.PaiementRepository;
import com.guideme.ms3_reservations_payments.repository.ReservationRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TraitementEcheancePaiementServiceTest {
    @Mock ReservationRepository reservationRepository;
    @Mock PaiementRepository paiementRepository;
    @Mock ReservationEventPublisher eventPublisher;
    @InjectMocks TraitementEcheancePaiementService service;

    @Test
    void especeDepasseeAnnuleReservationEtPublieAnnulation() {
        Reservation r = Reservation.builder().idReservation(9L).idClient(2L).nombrePlaces(1)
                .montantTotal(new BigDecimal("100")).statut(StatutReservation.CONFIRMEE)
                .dateLimitePaiement(LocalDateTime.now().minusMinutes(1)).build();
        Paiement cash = Paiement.builder().idReservation(9L).mode(ModePaiement.ESPECES)
                .statut(StatutPaiement.EN_ATTENTE).build();
        when(reservationRepository.findById(9L)).thenReturn(Optional.of(r));
        when(paiementRepository.findByIdReservation(9L)).thenReturn(List.of(cash));
        when(reservationRepository.save(any(Reservation.class))).thenAnswer(i -> i.getArgument(0));

        service.traiterEspeces(9L, LocalDateTime.now());

        assertThat(r.getStatut()).isEqualTo(StatutReservation.ANNULEE);
        assertThat(r.getMotifAnnulation()).isEqualTo("Paiement en espèces non reçu à temps");
        verify(eventPublisher).publierReservationAnnulee(r, StatutPaiement.EN_ATTENTE, false);
    }

    @Test
    void prelevementCreeUneSeuleFoisLeSoldeNetDeDon() {
        Reservation r = Reservation.builder().idReservation(10L).montantTotal(new BigDecimal("100"))
                .montantSupplementaireEnAttente(new BigDecimal("5"))
                .statut(StatutReservation.CONFIRMEE).datePrelevement(LocalDateTime.now().minusMinutes(1)).build();
        Paiement acompte = Paiement.builder().idReservation(10L).montant(new BigDecimal("21"))
                .montantDon(new BigDecimal("1")).acompte20(true).mode(ModePaiement.CARTE_BANCAIRE)
                .marqueCarte("VISA").quatreDerniersChiffres("4242").statut(StatutPaiement.VALIDE).build();
        List<Paiement> paiements = new ArrayList<>(List.of(acompte));
        List<Paiement> sauvegardes = new ArrayList<>();
        when(reservationRepository.findById(10L)).thenReturn(Optional.of(r));
        when(paiementRepository.findByIdReservation(10L)).thenAnswer(i -> List.copyOf(paiements));
        when(paiementRepository.findByCleIdempotence("prelevement-10"))
                .thenAnswer(i -> paiements.stream().filter(p -> "prelevement-10".equals(p.getCleIdempotence())).findFirst());
        when(paiementRepository.save(any(Paiement.class))).thenAnswer(i -> {
            Paiement paiement = i.getArgument(0);
            paiements.add(paiement);
            sauvegardes.add(paiement);
            return paiement;
        });
        when(reservationRepository.save(any(Reservation.class))).thenAnswer(i -> i.getArgument(0));

        service.traiterPrelevement(10L, LocalDateTime.now());
        service.traiterPrelevement(10L, LocalDateTime.now());

        assertThat(sauvegardes).hasSize(1);
        assertThat(sauvegardes.get(0).getMontant()).isEqualByComparingTo("75.000");
        assertThat(sauvegardes.get(0).getStatut()).isEqualTo(StatutPaiement.VALIDE);
        assertThat(sauvegardes.get(0).getCleIdempotence()).isEqualTo("prelevement-10");
        assertThat(sauvegardes.get(0).getMontantDon()).isEqualByComparingTo("0.000");
        assertThat(r.getDatePrelevement()).isNull();
    }
}
