package com.guideme.ms1users.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import com.guideme.ms1users.messaging.AdminEventPublisher;
import com.guideme.ms1users.dto.DocumentRequest;
import com.guideme.ms1users.dto.ValidationRequest;
import com.guideme.ms1users.entity.*;
import com.guideme.ms1users.exception.InvalidOperationException;
import com.guideme.ms1users.exception.ResourceNotFoundException;
import com.guideme.ms1users.repository.DocumentProfessionnelRepository;
import com.guideme.ms1users.repository.FichierDocumentRepository;
import com.guideme.ms1users.repository.UtilisateurRepository;
import com.guideme.ms1users.security.AccesUtilisateur;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.mockito.junit.jupiter.MockitoSettings;
import org.mockito.quality.Strictness;

@ExtendWith(MockitoExtension.class)
@MockitoSettings(strictness = Strictness.LENIENT)
class DocumentProfessionnelServiceTest {

    private static final byte[] PDF = "%PDF-1.7 test".getBytes(StandardCharsets.US_ASCII);

    @Mock DocumentProfessionnelRepository documents;
    @Mock UtilisateurRepository utilisateurs;
    @Mock FichierDocumentRepository fichiers;
    @Mock AccesUtilisateur acces;
    @Mock JournalAdmin journal;
    @Mock AdminEventPublisher adminEvents;
    final List<DocumentProfessionnel> enBase = new ArrayList<>();
    DocumentProfessionnelService service;

    @BeforeEach
    void init() {
        service = new DocumentProfessionnelService(documents, utilisateurs, fichiers, acces, journal, adminEvents);        when(documents.save(any())).thenAnswer(i -> i.getArgument(0));
        when(documents.findByUtilisateurIdUtilisateurOrderByDateDepotDesc(5L)).thenReturn(enBase);
    }

    private Utilisateur compte(Role role, StatutUtilisateur statut) {
        Utilisateur u = Utilisateur.builder().idUtilisateur(5L).role(role).statut(statut).build();
        when(utilisateurs.findById(5L)).thenReturn(Optional.of(u));
        return u;
    }

    private Long depose(Utilisateur u, TypeDocument type) {
        long id = enBase.size() + 1;
        DocumentProfessionnel d = DocumentProfessionnel.builder().idDocument(id).typeDocument(type)
                .cheminFichier("f.pdf").statutVerification(StatutVerification.EN_ATTENTE).utilisateur(u).build();
        enBase.add(d);
        when(documents.findById(id)).thenReturn(Optional.of(d));
        return id;
    }

    private void valider(Long id) {
        service.valider(id, new ValidationRequest(StatutVerification.VALIDE, null));
    }

    @Test
    void compteActiveSeulementQuandTousLesDocumentsSontValides() {
        Utilisateur u = compte(Role.PRESTATAIRE, StatutUtilisateur.EN_ATTENTE_VALIDATION);
        Long cin = depose(u, TypeDocument.CIN);
        Long licence = depose(u, TypeDocument.LICENCE_AGENCE);
        Long registre = depose(u, TypeDocument.REGISTRE_COMMERCE);
        valider(cin);
        valider(licence);
        assertThat(u.getStatut()).isEqualTo(StatutUtilisateur.EN_ATTENTE_VALIDATION);
        valider(registre);
        verify(journal, org.mockito.Mockito.times(3)).noter(org.mockito.ArgumentMatchers.eq(TypeActionAdmin.DOCUMENT_VALIDE), any(), any());
        verify(journal).noter(org.mockito.ArgumentMatchers.eq(TypeActionAdmin.COMPTE_ACCEPTE), any(), any());
        assertThat(u.getStatut()).isEqualTo(StatutUtilisateur.ACTIF);
    }

    @Test
    void guide_passeportAccepteALaPlaceDeLaCin_maisCartePro_obligatoire() {
        Utilisateur u = compte(Role.GUIDE, StatutUtilisateur.EN_ATTENTE_VALIDATION);
        valider(depose(u, TypeDocument.CIN));
        valider(depose(u, TypeDocument.PASSEPORT));
        assertThat(u.getStatut()).isEqualTo(StatutUtilisateur.EN_ATTENTE_VALIDATION);
        valider(depose(u, TypeDocument.CARTE_PRO_GUIDE));
        assertThat(u.getStatut()).isEqualTo(StatutUtilisateur.ACTIF);
    }

    @Test
    void compteDejaActif_resteActifApresUnDocumentSupplementaire() {
        Utilisateur u = compte(Role.CHAUFFEUR, StatutUtilisateur.ACTIF);
        valider(depose(u, TypeDocument.ASSURANCE));
        assertThat(u.getStatut()).isEqualTo(StatutUtilisateur.ACTIF);
    }

    @Test
    void depot_enregistreLeFichierEtSonTypeReel() {
        compte(Role.GUIDE, StatutUtilisateur.EN_ATTENTE_VALIDATION);
        var reponse = service.deposer(new DocumentRequest(5L, TypeDocument.CIN, null, null, "C:\\docs\\cin.jpg", PDF));
        assertThat(reponse.cheminFichier()).isEqualTo("cin.jpg");
        ArgumentCaptor<FichierDocument> f = ArgumentCaptor.forClass(FichierDocument.class);
        verify(fichiers).save(f.capture());
        assertThat(f.getValue().getContenu()).isEqualTo(PDF);
        assertThat(f.getValue().getType()).isEqualTo("application/pdf");
    }

    @Test
    void depot_refuseFichierAbsentTropGrosOuDunAutreFormat() {
        compte(Role.GUIDE, StatutUtilisateur.EN_ATTENTE_VALIDATION);
        byte[] tropGros = new byte[5 * 1024 * 1024 + 1];
        System.arraycopy(PDF, 0, tropGros, 0, PDF.length);
        for (byte[] contenu : new byte[][] {null, {}, tropGros, "<script>".getBytes(StandardCharsets.US_ASCII)}) {
            assertThatThrownBy(() -> service.deposer(
                    new DocumentRequest(5L, TypeDocument.CIN, null, null, "cin.pdf", contenu)))
                    .isInstanceOf(InvalidOperationException.class);
        }
        verify(documents, never()).save(any());
        verify(fichiers, never()).save(any());
    }

    @Test
    void fichier_luParLeProprietaireOuLAdmin_introuvablePourUnAutre() {
        Long id = depose(compte(Role.GUIDE, StatutUtilisateur.EN_ATTENTE_VALIDATION), TypeDocument.CIN);
        when(fichiers.findById(id)).thenReturn(Optional.of(
                FichierDocument.builder().idDocument(id).type("application/pdf").contenu(PDF).build()));
        when(acces.proprietaireOuAdmin(5L)).thenReturn(false);
        assertThatThrownBy(() -> service.fichier(id)).isInstanceOf(ResourceNotFoundException.class);
        when(acces.proprietaireOuAdmin(5L)).thenReturn(true);
        assertThat(service.fichier(id).contenu()).isEqualTo(PDF);
    }
}
