package com.guideme.ms1users.service;

import com.guideme.ms1users.client.ReservationClient;
import com.guideme.ms1users.dto.HistoriqueResponse;
import com.guideme.ms1users.dto.ReservationDto;
import com.guideme.ms1users.exception.ResourceNotFoundException;
import com.guideme.ms1users.repository.UtilisateurRepository;
import com.guideme.ms1users.security.AccesUtilisateur;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.List;

@Slf4j
@Service
@RequiredArgsConstructor
public class HistoriqueService {

    private final UtilisateurRepository repository;
    private final ReservationClient reservationClient;
    private final AccesUtilisateur acces;

    public HistoriqueResponse getHistorique(Long idUtilisateur) {
        if (!repository.existsById(idUtilisateur)) {
            throw new ResourceNotFoundException("Utilisateur introuvable : " + idUtilisateur);
        }
        // Un utilisateur ne voit que son historique ; l'admin voit tout.
        if (!acces.proprietaireOuAdmin(idUtilisateur)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acces refuse a cet historique");
        }

        List<ReservationDto> reservations = new ArrayList<>();
        List<String> indisponibles = new ArrayList<>();

        // Appel synchrone vers MS3 : si MS3 est arrete, l'historique reste disponible (sans reservations).
        try {
            reservations = reservationClient.parClient(idUtilisateur);
        } catch (RuntimeException e) {
            log.warn("MS3 indisponible pour l'historique de l'utilisateur {} : {}", idUtilisateur, e.getMessage());
            indisponibles.add("reservations (MS3)");
        }
        return new HistoriqueResponse(idUtilisateur, reservations, indisponibles);
    }
}