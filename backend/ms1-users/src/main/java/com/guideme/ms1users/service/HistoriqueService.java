package com.guideme.ms1users.service;

import com.guideme.ms1users.client.ReservationClient;
import com.guideme.ms1users.dto.HistoriqueResponse;
import com.guideme.ms1users.dto.ReservationDto;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.exception.ResourceNotFoundException;
import com.guideme.ms1users.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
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

    public HistoriqueResponse getHistorique(Long idUtilisateur) {
        Utilisateur u = repository.findById(idUtilisateur)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur introuvable : " + idUtilisateur));
        verifierAcces(u);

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

    // Un utilisateur ne voit que son historique ; l'admin voit tout.
    private void verifierAcces(Utilisateur u) {
        Authentication a = SecurityContextHolder.getContext().getAuthentication();
        boolean admin = a != null && a.getAuthorities().stream()
                .anyMatch(g -> g.getAuthority().equals("ROLE_ADMIN"));
        boolean proprietaire = a != null && u.getEmail().equals(a.getName());
        if (!admin && !proprietaire) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Acces refuse a cet historique");
        }
    }
}