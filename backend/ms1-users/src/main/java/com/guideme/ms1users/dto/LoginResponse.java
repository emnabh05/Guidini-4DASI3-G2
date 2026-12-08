package com.guideme.ms1users.dto;

import com.guideme.ms1users.entity.Role;
import com.guideme.ms1users.entity.StatutUtilisateur;

public record LoginResponse(
        String token, String type, Long idUtilisateur, String nom, String prenom,
        String email, Role role, StatutUtilisateur statut
) {}