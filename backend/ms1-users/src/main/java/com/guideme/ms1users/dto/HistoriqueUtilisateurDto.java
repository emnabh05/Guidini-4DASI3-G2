package com.guideme.ms1users.dto;

import java.time.LocalDateTime;
import java.util.List;

public record HistoriqueUtilisateurDto(
        Long idUtilisateur,
        String nom,
        String prenom,
        String email,
        String role,
        String statut,
        int nombreReservations,
        LocalDateTime derniereActivite,
        List<ReservationDto> reservations,
        List<EvenementHistorique> evenements
) {}