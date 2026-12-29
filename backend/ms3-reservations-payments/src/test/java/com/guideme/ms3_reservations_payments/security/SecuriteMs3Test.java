package com.guideme.ms3_reservations_payments.security;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.guideme.ms3_reservations_payments.client.Ms1ComptesClient;
import com.guideme.ms3_reservations_payments.config.AccesMs3;
import com.guideme.ms3_reservations_payments.config.ComptesActifsFilter.Compte;
import com.guideme.ms3_reservations_payments.config.SecurityConfig;
import com.guideme.ms3_reservations_payments.controller.PaiementController;
import com.guideme.ms3_reservations_payments.controller.ReservationController;
import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.repository.PaiementRepository;
import com.guideme.ms3_reservations_payments.repository.ReservationRepository;
import com.guideme.ms3_reservations_payments.service.PaiementService;
import com.guideme.ms3_reservations_payments.service.ReservationService;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

@WebMvcTest(controllers = {ReservationController.class, PaiementController.class},
        properties = "guidini.security.statut-compte-ttl=PT0S")
@Import({SecurityConfig.class, AccesMs3.class, SecuriteMs3Test.Conf.class})
class SecuriteMs3Test {

    @TestConfiguration @EnableWebSecurity static class Conf {}

    @Autowired MockMvc mvc;
    @MockitoBean ReservationService reservationService;
    @MockitoBean PaiementService paiementService;
    @MockitoBean ReservationRepository reservations;
    @MockitoBean PaiementRepository paiements;
    @MockitoBean Ms1ComptesClient ms1;

    static RequestPostProcessor acteur(long id, String role) {
        return jwt().jwt(j -> j.subject("kc-" + id).claim("guidini_id", id))
                .authorities(new SimpleGrantedAuthority("ROLE_" + role));
    }

    @BeforeEach
    void preparer() {
        when(ms1.moi()).thenAnswer(i -> new Compte(com.guideme.ms3_reservations_payments.config.KeycloakSecurity.idMetier(), "TOURISTE", "ACTIF"));
        Reservation r = new Reservation();
        r.setIdClient(1L);
        when(reservations.findById(10L)).thenReturn(Optional.of(r));
        when(reservations.findById(99L)).thenReturn(Optional.empty());
        when(reservationService.getReservations(any())).thenReturn(List.of());
    }

    private static final String CORPS = "{\"idClient\":1,\"typeReservation\":\"ACTIVITE\",\"idActivite\":1,"
            + "\"nombrePlaces\":1,\"nombreAdultes\":1,\"nombreEnfants\":0,\"participants\":[\"Ben Hassine\"],\"dateExperience\":\"2030-01-01T10:00:00\"}";

    @Test void sansJetonRefuse() throws Exception {
        mvc.perform(get("/api/reservations/10")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/reservations/10").header("X-User-Id", "1").header("X-User-Role", "ADMIN"))
                .andExpect(status().isUnauthorized());
    }

    @Test void disponibiliteLisibleSansJeton() throws Exception {
        mvc.perform(get("/api/reservations/disponibilite")
                .param("typeReservation", "ACTIVITE").param("idActivite", "1"))
                .andExpect(status().isOk());
    }

    @Test void listeCompleteReserveeAdmin() throws Exception {
        mvc.perform(get("/api/reservations").with(acteur(1, "TOURISTE"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/reservations").with(acteur(5, "ADMIN"))).andExpect(status().isOk());
    }

    @Test void reservationsDUnAutreClientInterdites() throws Exception {
        mvc.perform(get("/api/reservations/client/2").with(acteur(1, "TOURISTE"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/reservations/client/1").with(acteur(1, "TOURISTE"))).andExpect(status().isOk());
        mvc.perform(get("/api/reservations/client/1").with(acteur(5, "ADMIN"))).andExpect(status().isOk());
    }

    @Test void lectureModificationAnnulationSuppressionProteges() throws Exception {
        mvc.perform(get("/api/reservations/10").with(acteur(2, "TOURISTE"))).andExpect(status().isForbidden());
        mvc.perform(get("/api/reservations/10").with(acteur(1, "TOURISTE"))).andExpect(status().isOk());
        mvc.perform(get("/api/reservations/99").with(acteur(2, "TOURISTE"))).andExpect(status().isForbidden());
        mvc.perform(put("/api/reservations/10/participants").with(acteur(2, "TOURISTE"))
                .contentType(MediaType.APPLICATION_JSON).content("{\"participants\":[\"Ben Hassine\"]}")).andExpect(status().isForbidden());
        mvc.perform(patch("/api/reservations/10/cancel").with(acteur(2, "TOURISTE"))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/reservations/10").with(acteur(1, "TOURISTE"))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/reservations/10").with(acteur(5, "ADMIN"))).andExpect(status().isNoContent());
    }

    @Test void creationPourUnAutreClientRefusee() throws Exception {
        mvc.perform(post("/api/reservations").with(acteur(2, "TOURISTE")).contentType(MediaType.APPLICATION_JSON)
                .content(CORPS)).andExpect(status().isForbidden());
        verify(reservationService, never()).creerReservation(any());
        mvc.perform(post("/api/reservations").with(acteur(1, "PRESTATAIRE")).contentType(MediaType.APPLICATION_JSON)
                .content(CORPS)).andExpect(status().isForbidden());
    }

    @Test void paiementSurLaReservationDUnAutreRefuse() throws Exception {
        String corps = "{\"idReservation\":10,\"mode\":\"CARTE_BANCAIRE\",\"simulationEchec\":false,"
                + "\"numeroCarte\":\"4242424242424242\",\"titulaireCarte\":\"Ben Hassine\","
                + "\"expirationCarte\":\"12/30\",\"cryptogramme\":\"123\",\"codeSecure\":\"A1B2C3\","
                + "\"otpEssais\":0,\"arrondiAccepte\":false,\"acompte20\":false,\"supplementaire\":false,\"acceptePrelevement\":false}";
        mvc.perform(post("/api/paiements").with(acteur(2, "TOURISTE")).contentType(MediaType.APPLICATION_JSON)
                .content(corps)).andExpect(status().isForbidden());
        verify(paiementService, never()).effectuerPaiement(any());
        mvc.perform(get("/api/paiements/reservation/10").with(acteur(2, "TOURISTE"))).andExpect(status().isForbidden());
    }

    @Test void compteSuspenduNePeutPasEcrireAvecUnJetonEncoreValide() throws Exception {
        when(ms1.moi()).thenReturn(new Compte(1L, "TOURISTE", "SUSPENDU"));
        mvc.perform(patch("/api/reservations/10/cancel").with(acteur(1, "TOURISTE"))).andExpect(status().isForbidden());
        verify(reservationService, never()).annulerReservation(anyLong(), anyLong(), any());
    }

    @Test void ms1IndisponibleRefuseLEcriture() throws Exception {
        when(ms1.moi()).thenThrow(new IllegalStateException("MS1 down"));
        mvc.perform(patch("/api/reservations/10/cancel").with(acteur(1, "TOURISTE"))).andExpect(status().isServiceUnavailable());
    }
}
