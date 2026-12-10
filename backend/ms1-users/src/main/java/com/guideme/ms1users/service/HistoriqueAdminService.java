package com.guideme.ms1users.service;

import com.guideme.ms1users.client.ReservationClient;
import com.guideme.ms1users.dto.HistoriqueAdminResponse;
import com.guideme.ms1users.dto.HistoriqueUtilisateurDto;
import com.guideme.ms1users.dto.ReservationDto;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.repository.UtilisateurRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

@Slf4j
@Service
@RequiredArgsConstructor
public class HistoriqueAdminService {

    private final UtilisateurRepository repository;
    private final ReservationClient reservationClient;

    public HistoriqueAdminResponse getHistoriqueGlobal() {
        List<ReservationDto> reservations = new ArrayList<>();
        List<String> indisponibles = new ArrayList<>();

        // Appel synchrone vers MS3 : si MS3 est arrete, la page reste disponible.
        try {
            reservations = reservationClient.toutes();
        } catch (RuntimeException e) {
            log.warn("MS3 indisponible pour l'historique global : {}", e.getMessage());
            indisponibles.add("reservations (MS3)");
        }

        Map<Long, List<ReservationDto>> parClient = reservations.stream()
                .filter(r -> r.idClient() != null)
                .collect(Collectors.groupingBy(ReservationDto::idClient));

        List<HistoriqueUtilisateurDto> lignes = repository.findAll().stream()
                .map(u -> ligne(u, parClient.getOrDefault(u.getIdUtilisateur(), List.of())))
                .sorted(Comparator.comparing(HistoriqueUtilisateurDto::derniereActivite,
                        Comparator.nullsLast(Comparator.<LocalDateTime>reverseOrder())))
                .toList();

        return new HistoriqueAdminResponse(lignes, indisponibles);
    }

    private HistoriqueUtilisateurDto ligne(Utilisateur u, List<ReservationDto> reservations) {
        LocalDateTime derniere = reservations.stream()
                .map(ReservationDto::dateReservation)
                .filter(Objects::nonNull)
                .max(Comparator.naturalOrder())
                .orElse(null);
        return new HistoriqueUtilisateurDto(u.getIdUtilisateur(), u.getNom(), u.getPrenom(), u.getEmail(),
                u.getRole().name(), u.getStatut().name(), reservations.size(), derniere, reservations);
    }
}