package com.guideme.ms3_reservations_payments.service;

import com.guideme.ms3_reservations_payments.client.Ms2CatalogueClient;
import com.guideme.ms3_reservations_payments.client.dto.ProduitCatalogueResponse;
import com.guideme.ms3_reservations_payments.dto.ParticipantsRequest;
import com.guideme.ms3_reservations_payments.dto.ReservationRequest;
import com.guideme.ms3_reservations_payments.dto.ReservationResponse;
import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.entity.Paiement;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import com.guideme.ms3_reservations_payments.exception.BadRequestException;
import com.guideme.ms3_reservations_payments.exception.ConflictException;
import com.guideme.ms3_reservations_payments.repository.PaiementRepository;
import com.guideme.ms3_reservations_payments.repository.ReservationRepository;
import com.guideme.ms3_reservations_payments.messaging.ReservationEventPublisher;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ReservationServiceTest {

    @Mock
    private ReservationRepository reservationRepository;

    @Mock
    private PaiementRepository paiementRepository;

    @Mock
    private Ms2CatalogueClient ms2CatalogueClient;

    @Mock
    private ReservationEventPublisher eventPublisher;

    @InjectMocks
    private ReservationService service;

    @BeforeEach
    void init() {
        ReflectionTestUtils.setField(service, "expirationMinutes", 30L);
        org.mockito.Mockito.lenient().when(ms2CatalogueClient.getProduitPublie(10L))
                .thenReturn(new ProduitCatalogueResponse(10L, new BigDecimal("50"), 20));
    }

    private Reservation reservation(StatutReservation statut, LocalDateTime date) {
        return Reservation.builder()
                .idReservation(1L)
                .idClient(1L)
                .typeReservation(TypeReservation.ACTIVITE)
                .idActivite(10L)
                .nombrePlaces(3)
                .participants(new ArrayList<>(List.of("Emna", "Sami", "Yasmine")))
                .montantTotal(new BigDecimal("150"))
                .dateReservation(date)
                .dateExperience(LocalDateTime.now().plusDays(5))
                .statut(statut)
                .build();
    }

    @Test
    void calculerMontant_3PlacesA50Tnd_Donne150() {
        assertThat(service.calculerMontant(new BigDecimal("50"), 3)).isEqualByComparingTo("150");
    }

    @Test
    void creerReservation_valide_montant150EtEnAttentePaiement() {
        when(reservationRepository.save(any(Reservation.class))).thenAnswer(i -> {
            Reservation reservation = i.getArgument(0);
            if (reservation.getIdReservation() == null) reservation.setIdReservation(1L);
            return reservation;
        });
        ReservationRequest req = new ReservationRequest(1L, TypeReservation.ACTIVITE, 10L, null, 3,
                List.of("Emna", "Sami", "Yasmine"), LocalDateTime.now().plusDays(5));

        ReservationResponse rep = service.creerReservation(req);

        assertThat(rep.montantTotal()).isEqualByComparingTo("150");
        assertThat(rep.statut()).isEqualTo(StatutReservation.EN_ATTENTE_PAIEMENT);
        assertThat(rep.dateExpiration()).isAfter(LocalDateTime.now());
    }

    @Test
    void creerReservation_prixAdulteEtEnfant_DateMS2EtExpirationCourte() {
        LocalDateTime dateActivite = LocalDateTime.now().plusDays(8).toLocalDate().atTime(12, 0);
        when(ms2CatalogueClient.getProduitPublie(10L)).thenReturn(new ProduitCatalogueResponse(
                10L, new BigDecimal("390"), 20, new BigDecimal("250"), dateActivite.toLocalDate(), 7L));
        when(reservationRepository.save(any(Reservation.class))).thenAnswer(i -> {
            Reservation reservation = i.getArgument(0);
            if (reservation.getIdReservation() == null) reservation.setIdReservation(1L);
            return reservation;
        });

        ReservationResponse rep = service.creerReservation(new ReservationRequest(1L, TypeReservation.ACTIVITE,
                10L, null, 2, List.of("Emna Ben Hassine", "Sami Ben Ali"), null, 1, 1));

        assertThat(rep.montantTotal()).isEqualByComparingTo("640");
        assertThat(rep.dateExperience()).isEqualTo(dateActivite);
        assertThat(rep.nombreAdultes()).isEqualTo(1);
        assertThat(rep.nombreEnfants()).isEqualTo(1);
    }

    @Test
    void getReservationsPrestataire_neRetourneQueLesReservationsDeSesPublications() {
        Reservation proprietaire = reservation(StatutReservation.CONFIRMEE, LocalDateTime.now().minusHours(1));
        Reservation autreAgence = reservation(StatutReservation.CONFIRMEE, LocalDateTime.now());
        autreAgence.setIdReservation(2L);
        autreAgence.setIdActivite(11L);
        when(reservationRepository.findAll()).thenReturn(List.of(proprietaire, autreAgence));
        when(ms2CatalogueClient.getProduitPublie(10L)).thenReturn(new ProduitCatalogueResponse(
                10L, new BigDecimal("50"), 20, null, null, 7L));
        when(ms2CatalogueClient.getProduitPublie(11L)).thenReturn(new ProduitCatalogueResponse(
                11L, new BigDecimal("80"), 20, null, null, 9L));

        List<ReservationResponse> resultat = service.getReservationsPrestataire(7L);

        assertThat(resultat).hasSize(1);
        assertThat(resultat.get(0).idReservation()).isEqualTo(1L);
    }

    @Test
    void creerReservation_3PlacesMais2Noms_Refusee() {
        ReservationRequest req = new ReservationRequest(1L, TypeReservation.ACTIVITE, 10L, null, 3,
                List.of("Emna", "Sami"), LocalDateTime.now().plusDays(5));

        assertThatThrownBy(() -> service.creerReservation(req))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("participants");
    }

    @Test
    void creerReservation_activiteSansIdActivite_Refusee() {
        ReservationRequest req = new ReservationRequest(1L, TypeReservation.ACTIVITE, null, null, 1,
                List.of("Emna"), LocalDateTime.now().plusDays(5));

        assertThatThrownBy(() -> service.creerReservation(req))
                .isInstanceOf(BadRequestException.class)
                .hasMessageContaining("idActivite");
    }

    @Test
    void annuler_paiementValide_rembourseEtMetAJourStatuts() {
        Reservation r = reservation(StatutReservation.CONFIRMEE, LocalDateTime.now().minusHours(9));
        Paiement paiement = Paiement.builder().idReservation(1L).montant(new BigDecimal("150"))
                .statut(StatutPaiement.VALIDE).build();
        when(reservationRepository.findById(1L)).thenReturn(Optional.of(r));
        when(paiementRepository.findFirstByIdReservationOrderByDatePaiementDesc(1L)).thenReturn(Optional.of(paiement));
        when(paiementRepository.findByIdReservation(1L)).thenReturn(List.of(paiement));
        when(reservationRepository.save(any(Reservation.class))).thenAnswer(i -> i.getArgument(0));

        ReservationResponse rep = service.annulerReservation(1L, 1L, "Changement de programme");

        assertThat(rep.statut()).isEqualTo(StatutReservation.ANNULEE);
        assertThat(rep.statutPaiement()).isEqualTo(StatutPaiement.REMBOURSE);
        assertThat(rep.motifAnnulation()).isEqualTo("Changement de programme");
    }

    @Test
    void annuler_paiementValideMoinsDe48hAvant_NeRemboursePas() {
        Reservation r = reservation(StatutReservation.CONFIRMEE, LocalDateTime.now().minusHours(1));
        r.setDateExperience(LocalDateTime.now().plusHours(24));
        Paiement paiement = Paiement.builder().idReservation(1L).montant(new BigDecimal("150"))
                .statut(StatutPaiement.VALIDE).build();
        when(reservationRepository.findById(1L)).thenReturn(Optional.of(r));
        when(paiementRepository.findFirstByIdReservationOrderByDatePaiementDesc(1L)).thenReturn(Optional.of(paiement));
        when(paiementRepository.findByIdReservation(1L)).thenReturn(List.of(paiement));
        when(reservationRepository.save(any(Reservation.class))).thenAnswer(i -> i.getArgument(0));

        ReservationResponse rep = service.annulerReservation(1L, 1L, null);

        assertThat(rep.statut()).isEqualTo(StatutReservation.ANNULEE);
        assertThat(rep.statutPaiement()).isEqualTo(StatutPaiement.VALIDE);
    }
    @Test
    void annuler_paiementEnAttente_neCreePasDeRemboursement() {
        Reservation r = reservation(StatutReservation.CONFIRMEE, LocalDateTime.now().minusHours(9));
        Paiement paiement = Paiement.builder().idReservation(1L).montant(new BigDecimal("150"))
                .statut(StatutPaiement.EN_ATTENTE).build();
        when(reservationRepository.findById(1L)).thenReturn(Optional.of(r));
        when(paiementRepository.findFirstByIdReservationOrderByDatePaiementDesc(1L)).thenReturn(Optional.of(paiement));
        when(paiementRepository.findByIdReservation(1L)).thenReturn(List.of(paiement));
        when(reservationRepository.save(any(Reservation.class))).thenAnswer(i -> i.getArgument(0));

        ReservationResponse rep = service.annulerReservation(1L, 1L, null);

        assertThat(rep.statut()).isEqualTo(StatutReservation.ANNULEE);
        assertThat(rep.statutPaiement()).isEqualTo(StatutPaiement.EN_ATTENTE);
    }
    @Test
    void annuler_nonPayee_neCreeAucunRemboursement() {
        Reservation r = reservation(StatutReservation.EN_ATTENTE_PAIEMENT, LocalDateTime.now());
        when(reservationRepository.findById(1L)).thenReturn(Optional.of(r));
        when(reservationRepository.save(any(Reservation.class))).thenAnswer(i -> i.getArgument(0));

        ReservationResponse rep = service.annulerReservation(1L, 1L, null);

        assertThat(rep.statut()).isEqualTo(StatutReservation.ANNULEE);
        assertThat(rep.statutPaiement()).isNull();
    }
    @Test
    void annuler_dejaAnnulee_Conflit() {
        Reservation r = reservation(StatutReservation.ANNULEE, LocalDateTime.now());
        when(reservationRepository.findById(1L)).thenReturn(Optional.of(r));

        assertThatThrownBy(() -> service.annulerReservation(1L, 1L, null)).isInstanceOf(ConflictException.class);
    }

    @Test
    void annulerRembourseTousLesPaiementsValides() {
        Reservation r = reservation(StatutReservation.CONFIRMEE, LocalDateTime.now().minusHours(1));
        Paiement acompte = Paiement.builder().idPaiement(1L).idReservation(1L).montant(new BigDecimal("30"))
                .statut(StatutPaiement.VALIDE).build();
        Paiement solde = Paiement.builder().idPaiement(2L).idReservation(1L).montant(new BigDecimal("120"))
                .statut(StatutPaiement.VALIDE).build();
        when(reservationRepository.findById(1L)).thenReturn(Optional.of(r));
        when(paiementRepository.findByIdReservation(1L)).thenReturn(List.of(acompte, solde));
        when(paiementRepository.findFirstByIdReservationOrderByDatePaiementDesc(1L)).thenReturn(Optional.of(solde));
        when(reservationRepository.save(any(Reservation.class))).thenAnswer(i -> i.getArgument(0));
        when(paiementRepository.saveAll(any())).thenAnswer(i -> i.getArgument(0));

        ReservationResponse rep = service.annulerReservation(1L, 1L, null);

        assertThat(acompte.getStatut()).isEqualTo(StatutPaiement.REMBOURSE);
        assertThat(solde.getStatut()).isEqualTo(StatutPaiement.REMBOURSE);
        assertThat(rep.statutPaiement()).isEqualTo(StatutPaiement.REMBOURSE);
    }

    @Test
    void modifierParticipants_reservationAnnulee_Conflit() {
        Reservation r = reservation(StatutReservation.ANNULEE, LocalDateTime.now());
        when(reservationRepository.findById(1L)).thenReturn(Optional.of(r));

        assertThatThrownBy(() -> service.modifierParticipants(1L, new ParticipantsRequest(List.of("A", "B", "C"))))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void expirer_reservationNonPayeeDepuisPlusDe15Min_PasseAExpiree() {
        Reservation r = reservation(StatutReservation.EN_ATTENTE_PAIEMENT, LocalDateTime.now().minusMinutes(40));
        when(reservationRepository.findByStatutAndDateExpirationBefore(
                eq(StatutReservation.EN_ATTENTE_PAIEMENT), any(LocalDateTime.class))).thenReturn(List.of(r));

        int nombre = service.expirerReservationsNonPayees();

        assertThat(nombre).isEqualTo(1);
        assertThat(r.getStatut()).isEqualTo(StatutReservation.EXPIREE);
    }

    private Reservation avecPrelevement() {
        ReflectionTestUtils.setField(service, "echeanceHeures", 72L);
        Reservation r = reservation(StatutReservation.CONFIRMEE, LocalDateTime.now());
        r.setDateExperience(java.time.LocalDate.now().plusDays(10).atTime(12, 0));
        r.setDatePrelevement(r.getDateExperience().minusHours(72));
        when(reservationRepository.findById(1L)).thenReturn(Optional.of(r));
        return r;
    }

    @Test
    void deplacerPrelevement_avantLaLimite_estAccepte() {
        avecPrelevement();
        when(reservationRepository.save(any(Reservation.class))).thenAnswer(i -> i.getArgument(0));
        java.time.LocalDate jour = java.time.LocalDate.now().plusDays(3);

        ReservationResponse rep = service.deplacerPrelevement(1L, jour);

        assertThat(rep.datePrelevement()).isEqualTo(jour.atTime(12, 0));
    }

    @Test
    void deplacerPrelevement_apresLaLimite_donneConflit() {
        avecPrelevement();
        assertThatThrownBy(() -> service.deplacerPrelevement(1L, java.time.LocalDate.now().plusDays(8)))
                .isInstanceOf(ConflictException.class);
    }

    @Test
    void deplacerPrelevement_dansLePasse_donneBadRequest() {
        avecPrelevement();
        assertThatThrownBy(() -> service.deplacerPrelevement(1L, java.time.LocalDate.now().minusDays(1)))
                .isInstanceOf(BadRequestException.class);
    }
}
