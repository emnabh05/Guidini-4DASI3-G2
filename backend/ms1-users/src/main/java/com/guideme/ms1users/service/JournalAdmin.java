package com.guideme.ms1users.service;

import com.guideme.ms1users.entity.ActionAdmin;
import com.guideme.ms1users.entity.TypeActionAdmin;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.repository.ActionAdminRepository;
import com.guideme.ms1users.security.AccesUtilisateur;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/** Enregistre les decisions des administrateurs, dans la meme transaction que la decision elle-meme. */
@Component
@RequiredArgsConstructor
public class JournalAdmin {

    private final ActionAdminRepository repository;
    private final AccesUtilisateur acces;

    public void noter(TypeActionAdmin type, Utilisateur concerne, String detail) {
        Long idAdmin = acces.idCourant();
        if (idAdmin == null) return;
        repository.save(ActionAdmin.builder()
                .type(type)
                .idAdmin(idAdmin)
                .idUtilisateur(concerne.getIdUtilisateur())
                .nomUtilisateur(concerne.getPrenom() + " " + concerne.getNom())
                .detail(detail)
                .build());
    }
}
