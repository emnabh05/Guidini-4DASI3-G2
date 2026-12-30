package com.guideme.ms1users.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.guideme.ms1users.client.PublicationClient;
import com.guideme.ms1users.client.ReservationClient;
import com.guideme.ms1users.dto.*;
import com.guideme.ms1users.entity.*;
import com.guideme.ms1users.repository.ActionAdminRepository;
import com.guideme.ms1users.repository.DocumentProfessionnelRepository;
import com.guideme.ms1users.repository.UtilisateurRepository;
import java.time.LocalDateTime;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class HistoriqueAdminServiceTest {

    private static final LocalDateTime J0 = LocalDateTime.of(2026, 12, 1, 10, 0);

    final UtilisateurRepository utilisateurs = mock();
    final DocumentProfessionnelRepository documents = mock();
    final ActionAdminRepository actions = mock();
    final ReservationClient ms3 = mock();
    final PublicationClient ms2 = mock();
    final HistoriqueAdminService service = new HistoriqueAdminService(utilisateurs, documents, actions, ms3, ms2);

    @BeforeEach
    void comptes() {
        Utilisateur prestataire = compte(3, Role.PRESTATAIRE);
        when(utilisateurs.findAll()).thenReturn(List.of(compte(1, Role.ADMIN), prestataire));
        when(documents.findAll()).thenReturn(List.of(DocumentProfessionnel.builder().typeDocument(TypeDocument.CIN)
                .statutVerification(StatutVerification.VALIDE).utilisateur(prestataire)
                .dateDepot(J0.plusDays(1)).dateVerification(J0.plusDays(2)).build()));
        when(actions.findAll()).thenReturn(List.of(
                action(TypeActionAdmin.DOCUMENT_VALIDE, "CIN", 2), action(TypeActionAdmin.COMPTE_SUSPENDU, null, 5)));
        when(ms2.produits()).thenReturn(List.of(
                new PublicationDto("Médina", "ACTIVITE", "PUBLIEE", 3L, 1L, null, J0.plusDays(3))));
        when(ms2.offres()).thenReturn(List.of(
                new PublicationDto("Pack", null, "REFUSEE", 3L, 1L, "Prix manquant", J0.plusDays(4))));
    }

    private static Utilisateur compte(long id, Role role) {
        return Utilisateur.builder().idUtilisateur(id).prenom("P" + id).nom("N").role(role)
                .statut(StatutUtilisateur.ACTIF).dateCreation(J0).build();
    }

    private static ActionAdmin action(TypeActionAdmin type, String detail, int jour) {
        return ActionAdmin.builder().type(type).idAdmin(1L).idUtilisateur(3L).nomUtilisateur("P3 N").detail(detail)
                .dateAction(J0.plusDays(jour)).build();
    }

    private HistoriqueUtilisateurDto ligne(HistoriqueAdminResponse r, long id) {
        return r.utilisateurs().stream().filter(u -> u.idUtilisateur() == id).findFirst().orElseThrow();
    }

    @Test
    void prestataire_voitSesPublicationsSesDocumentsEtLesDecisions() {
        HistoriqueUtilisateurDto l = ligne(service.getHistoriqueGlobal(), 3);
        assertThat(l.evenements()).extracting(EvenementHistorique::action, EvenementHistorique::detail).containsExactly(
                tuple("Compte suspendu", null), tuple("Offre créée", "Pack — refusée"),
                tuple("Activité créée", "Médina — publiée"), tuple("Document validé", "CIN"),
                tuple("Document déposé", "CIN"), tuple("Compte créé", null));
        assertThat(l.derniereActivite()).as("une decision recue n'est pas une activite du compte").isEqualTo(J0.plusDays(4));
    }

    @Test
    void admin_voitSesDecisions() {
        HistoriqueUtilisateurDto l = ligne(service.getHistoriqueGlobal(), 1);
        assertThat(l.evenements()).extracting(EvenementHistorique::action, EvenementHistorique::detail).containsExactly(
                tuple("Compte suspendu", "P3 N"), tuple("Document validé", "P3 N — CIN"), tuple("Compte créé", null),
                tuple("Publication validée", "Médina"), tuple("Publication refusée", "Pack — Prix manquant"));
    }

    @Test
    void ms2EtMs3Arretes_laPageResteDisponible() {
        when(ms2.produits()).thenThrow(new RuntimeException("arrete"));
        when(ms3.toutes()).thenThrow(new RuntimeException("arrete"));
        HistoriqueAdminResponse r = service.getHistoriqueGlobal();
        assertThat(r.sourcesIndisponibles()).containsExactly("reservations (MS3)", "produits et offres (MS2)");
        assertThat(ligne(r, 3).evenements()).extracting(EvenementHistorique::action)
                .contains("Compte créé", "Document déposé", "Compte suspendu");
    }
}
