package com.guideme.ms1users.service;

import com.guideme.ms1users.dto.DocumentRequest;
import com.guideme.ms1users.dto.DocumentResponse;
import com.guideme.ms1users.dto.FichierResponse;
import com.guideme.ms1users.dto.ValidationRequest;
import com.guideme.ms1users.entity.*;
import com.guideme.ms1users.exception.InvalidOperationException;
import com.guideme.ms1users.exception.InvalidRoleException;
import com.guideme.ms1users.exception.ResourceNotFoundException;
import com.guideme.ms1users.repository.DocumentProfessionnelRepository;
import com.guideme.ms1users.repository.FichierDocumentRepository;
import com.guideme.ms1users.repository.UtilisateurRepository;
import com.guideme.ms1users.security.AccesUtilisateur;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import com.guideme.ms1users.messaging.AdminEventPublisher;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@RequiredArgsConstructor
@Transactional
public class DocumentProfessionnelService {

    private final DocumentProfessionnelRepository repository;
    private final UtilisateurRepository utilisateurRepository;
    private final FichierDocumentRepository fichiers;
    private final AccesUtilisateur acces;
    private final JournalAdmin journal;
    private final AdminEventPublisher adminEvents;
    private static final int TAILLE_MAX = 5 * 1024 * 1024;

    // Dépôt d'un document (étapes 5-8 et 16-19 du diagramme de séquence)
    public DocumentResponse deposer(DocumentRequest req) {
        Utilisateur u = findUtilisateur(req.idUtilisateur());
        if (u.getRole() == Role.TOURISTE || u.getRole() == Role.ADMIN) {
            throw new InvalidRoleException("Seuls un GUIDE, CHAUFFEUR ou PRESTATAIRE peuvent déposer des documents");
        }
        String type = typeFichier(req.contenu());
        DocumentProfessionnel d = DocumentProfessionnel.builder()
                .typeDocument(req.typeDocument())
                .numeroDocument(req.numeroDocument())
                .dateExpiration(req.dateExpiration())
                .cheminFichier(nomSeul(req.cheminFichier()))
                .statutVerification(StatutVerification.EN_ATTENTE)
                .utilisateur(u)
                .build();
        // Nouveau document après un refus : le compte repasse en attente de validation
        if (u.getStatut() == StatutUtilisateur.REFUSE) {
            u.setStatut(StatutUtilisateur.EN_ATTENTE_VALIDATION);
            utilisateurRepository.save(u);
        }
        d = repository.save(d);
        fichiers.save(FichierDocument.builder().document(d).type(type).contenu(req.contenu()).build());
                if (u.getStatut() == StatutUtilisateur.EN_ATTENTE_VALIDATION) {
            adminEvents.documentDepose(d.getIdDocument(), u.getPrenom() + " " + u.getNom());
        }
        return toResponse(d);
    }

    /** Un document d'un autre compte est annonce introuvable, pour ne pas reveler son existence. */
    @Transactional(readOnly = true)
    public FichierResponse fichier(Long idDocument) {
        DocumentProfessionnel d = repository.findById(idDocument)
                .filter(doc -> acces.proprietaireOuAdmin(doc.getUtilisateur().getIdUtilisateur()))
                .orElseThrow(() -> new ResourceNotFoundException("Document introuvable : " + idDocument));
        FichierDocument f = fichiers.findById(idDocument)
                .orElseThrow(() -> new ResourceNotFoundException("Aucun fichier enregistré pour ce document."));
        return new FichierResponse(d.getCheminFichier(), f.getType(), f.getContenu());
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> mesDocuments(Long idUtilisateur) {
        findUtilisateur(idUtilisateur);
        return repository.findByUtilisateurIdUtilisateurOrderByDateDepotDesc(idUtilisateur)
                .stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public List<DocumentResponse> listerParStatut(StatutVerification statut) {
        List<DocumentProfessionnel> docs = (statut == null)
                ? repository.findAll()
                : repository.findByStatutVerificationOrderByDateDepotAsc(statut);
        return docs.stream().map(this::toResponse).toList();
    }

    // Validation / refus par l'admin (étapes 9-12 et 20-23)
    public DocumentResponse valider(Long idDocument, ValidationRequest req) {
        DocumentProfessionnel d = repository.findById(idDocument)
                .orElseThrow(() -> new ResourceNotFoundException("Document introuvable : " + idDocument));

        if (req.decision() == StatutVerification.EN_ATTENTE) {
            throw new InvalidOperationException("La décision doit être VALIDE ou REFUSE");
        }
        if (d.getStatutVerification() != StatutVerification.EN_ATTENTE) {
            throw new InvalidOperationException("Ce document a déjà été traité : " + d.getStatutVerification());
        }

        Utilisateur u = d.getUtilisateur();
        if (u.getStatut() == StatutUtilisateur.SUSPENDU || u.getStatut() == StatutUtilisateur.DESACTIVE) {
            throw new InvalidOperationException("Compte suspendu ou désactivé : réactivez-le d'abord.");
        }
        d.setDateVerification(LocalDateTime.now());

        if (req.decision() == StatutVerification.VALIDE) {
            d.setStatutVerification(StatutVerification.VALIDE);
            d.setMotifRefus(null);
            journal.noter(TypeActionAdmin.DOCUMENT_VALIDE, u, HistoriqueAdminService.nom(d.getTypeDocument()));
            // Le compte n'est active que lorsque tous les documents demandes pour son role sont valides.
            if (DocumentsRequis.complets(u.getRole(), typesValides(u, d))) {
                if (u.getStatut() != StatutUtilisateur.ACTIF) {
                    journal.noter(TypeActionAdmin.COMPTE_ACCEPTE, u, "tous les documents sont validés");
                }
                u.setStatut(StatutUtilisateur.ACTIF);
            }
        } else {
            if (req.motifRefus() == null || req.motifRefus().isBlank()) {
                throw new InvalidOperationException("Le motif de refus est obligatoire");
            }
            d.setStatutVerification(StatutVerification.REFUSE);
            d.setMotifRefus(req.motifRefus());
            journal.noter(TypeActionAdmin.DOCUMENT_REFUSE, u,
                    HistoriqueAdminService.nom(d.getTypeDocument()) + " — " + req.motifRefus());
            u.setStatut(StatutUtilisateur.REFUSE);
        }
        utilisateurRepository.save(u);
        return toResponse(repository.save(d));
    }

    /** Types deja valides pour ce compte, y compris le document en cours de validation. */
    private Set<TypeDocument> typesValides(Utilisateur u, DocumentProfessionnel enCours) {
        Set<TypeDocument> types = repository
                .findByUtilisateurIdUtilisateurOrderByDateDepotDesc(u.getIdUtilisateur()).stream()
                .filter(doc -> doc.getStatutVerification() == StatutVerification.VALIDE)
                .map(DocumentProfessionnel::getTypeDocument).collect(Collectors.toSet());
        types.add(enCours.getTypeDocument());
        return types;
    }

    /** Le type est reconnu sur le contenu : ni l'extension ni le type annonce par le navigateur ne sont crus. */
    private static String typeFichier(byte[] c) {
        if (c == null || c.length == 0) {
            throw new InvalidOperationException("Le fichier est obligatoire (PDF, JPEG ou PNG).");
        }
        if (c.length > TAILLE_MAX) {
            throw new InvalidOperationException("Fichier trop volumineux (5 Mo maximum).");
        }
        if (commencePar(c, '%', 'P', 'D', 'F', '-')) return "application/pdf";
        if (commencePar(c, 0xFF, 0xD8, 0xFF)) return "image/jpeg";
        if (commencePar(c, 0x89, 'P', 'N', 'G')) return "image/png";
        throw new InvalidOperationException("Format non accepté : PDF, JPEG ou PNG uniquement.");
    }

    private static boolean commencePar(byte[] c, int... debut) {
        if (c.length < debut.length) return false;
        for (int i = 0; i < debut.length; i++) {
            if ((c[i] & 0xFF) != debut[i]) return false;
        }
        return true;
    }

    /** Garde seulement le nom du fichier, sans dossier. */
    private static String nomSeul(String chemin) {
        String nom = chemin.substring(Math.max(chemin.lastIndexOf('/'), chemin.lastIndexOf('\\')) + 1).trim();
        return nom.isEmpty() ? "document" : nom;
    }

    private Utilisateur findUtilisateur(Long id) {
        return utilisateurRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur introuvable : " + id));
    }

    private DocumentResponse toResponse(DocumentProfessionnel d) {
        return new DocumentResponse(d.getIdDocument(), d.getUtilisateur().getIdUtilisateur(),
                d.getTypeDocument(), d.getNumeroDocument(), d.getDateExpiration(), d.getCheminFichier(),
                d.getStatutVerification(), d.getMotifRefus(), d.getDateDepot(), d.getDateVerification());
    }
}