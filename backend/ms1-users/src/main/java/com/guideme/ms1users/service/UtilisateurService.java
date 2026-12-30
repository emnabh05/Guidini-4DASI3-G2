package com.guideme.ms1users.service;

import com.guideme.ms1users.dto.UtilisateurRequest;
import com.guideme.ms1users.dto.UtilisateurResponse;
import com.guideme.ms1users.entity.Role;
import com.guideme.ms1users.entity.StatutUtilisateur;
import com.guideme.ms1users.entity.TypeActionAdmin;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.exception.EmailAlreadyUsedException;
import com.guideme.ms1users.exception.InvalidOperationException;
import com.guideme.ms1users.exception.ResourceNotFoundException;
import com.guideme.ms1users.keycloak.KeycloakAdminClient;
import com.guideme.ms1users.keycloak.KeycloakException;
import com.guideme.ms1users.repository.UtilisateurRepository;
import com.guideme.ms1users.security.AccesUtilisateur;
import lombok.RequiredArgsConstructor;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.server.ResponseStatusException;
import com.guideme.ms1users.entity.Role;
import com.guideme.ms1users.messaging.AdminEventPublisher;

import java.util.List;
import java.util.Map;

/**
 * MySQL garde le profil et le statut ; Keycloak gere l'authentification (mot de passe, jetons, role d'authentification).
 * Les deux sont synchronises ici, avec compensation : si la creation reussit dans Keycloak mais que MySQL echoue
 * (ou l'inverse), aucun compte orphelin ne subsiste.
 */
@Service
@RequiredArgsConstructor
@Transactional
public class UtilisateurService {

    private static final Logger LOG = LoggerFactory.getLogger(UtilisateurService.class);

    private final UtilisateurRepository repository;
        private final ProfilTouristeService profilTouristeService;
    private final PrestataireService prestataireService;
    private final ProfilProfessionnelService profilProfessionnelService;
    private final KeycloakAdminClient keycloak;
    private final AccesUtilisateur acces;
    private final JournalAdmin journal;
private final AdminEventPublisher adminEvents;
    public UtilisateurResponse create(UtilisateurRequest req) {
        if (req.motDePasse() == null || req.motDePasse().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Le mot de passe est obligatoire (8 caractères minimum)");
        }
        if (req.role() == Role.ADMIN && !acces.estAdmin()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Seul un administrateur peut créer un compte ADMIN");
        }
        if (repository.existsByEmail(req.email())) {
            throw new EmailAlreadyUsedException(req.email());
        }
        Utilisateur u = Utilisateur.builder()
                .nom(req.nom())
                .prenom(req.prenom())
                .email(req.email())
                .telephone(req.telephone())
                .role(req.role())
                .statut(statutInitial(req.role()))
                .build();
        // 1) MySQL d'abord (identifiant numerique necessaire au claim guidini_id), sans valider la transaction.
        u = repository.saveAndFlush(u);

        // 2) Keycloak ; un echec leve une exception => la transaction MySQL est annulee.
        String keycloakId;
        try {
            keycloakId = keycloak.creer(new KeycloakAdminClient.Compte(u.getEmail(), u.getPrenom(), u.getNom(),
                    u.getRole(), u.getIdUtilisateur(), true, req.motDePasse(), false));
        } catch (KeycloakException ex) {
            if (ex.getType() == KeycloakException.Type.CONFLIT) {
                throw new EmailAlreadyUsedException(req.email());
            }
            throw ex;
        }
        compenserSiEchecMysql(keycloakId);

                // 3) Lien definitif avec le compte Keycloak.
        u.setKeycloakId(keycloakId);
        Utilisateur sauve = repository.save(u);

        // 4) Profil du role, dans la meme transaction : un echec annule aussi le compte Keycloak (compensation).
                creerProfilInitial(sauve, req);
        if (sauve.getStatut() == StatutUtilisateur.EN_ATTENTE_VALIDATION) {
            apresValidation(() -> adminEvents.inscriptionProfessionnel(
                    sauve.getIdUtilisateur(), sauve.getPrenom() + " " + sauve.getNom(), sauve.getRole().name()));
        }
        return toResponse(sauve, true);
    }

    /**
     * Premiere connexion avec Google : le compte existe dans Keycloak mais pas encore dans Guidini. Il est toujours
     * cree en TOURISTE ; les autres roles passent par l'inscription et la validation des documents.
     * Un nouvel appel ne cree pas de doublon : il remet seulement l'identifiant et le role dans Keycloak.
     */
    public UtilisateurResponse premiereConnexion(Jwt jeton) {
        String sub = jeton.getSubject();
        Utilisateur u = repository.findByKeycloakId(sub).orElseGet(() -> creerTouriste(jeton));
        // Keycloak en dernier : un echec annule la creation dans MySQL.
        keycloak.rattacher(sub, u.getIdUtilisateur(), u.getRole());
        return toResponse(u, true);
    }

    private Utilisateur creerTouriste(Jwt jeton) {
        if (aUnRoleMetier(jeton)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Ce compte Keycloak a déjà un rôle Guidini.");
        }
        String email = jeton.getClaimAsString("email");
        if (email == null || email.isBlank() || !Boolean.TRUE.equals(jeton.getClaimAsBoolean("email_verified"))) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "L'adresse e-mail de ce compte n'est pas vérifiée.");
        }
        if (repository.existsByEmail(email)) {
            throw new EmailAlreadyUsedException(email);
        }
        String prenom = texte(jeton.getClaimAsString("given_name"), email.substring(0, email.indexOf('@')));
        return repository.saveAndFlush(Utilisateur.builder()
                .prenom(prenom)
                .nom(texte(jeton.getClaimAsString("family_name"), prenom))
                .email(email)
                .keycloakId(jeton.getSubject())
                .role(Role.TOURISTE)
                .statut(statutInitial(Role.TOURISTE))
                .build());
    }

    private static boolean aUnRoleMetier(Jwt jeton) {
        Map<String, Object> acces = jeton.getClaimAsMap("realm_access");
        return acces != null && acces.get("roles") instanceof List<?> roles
                && java.util.Arrays.stream(Role.values()).anyMatch(r -> roles.contains(r.name()));
    }

    /** Valeur du jeton, ou valeur de remplacement ; limitee a la taille des colonnes nom et prenom. */
    private static String texte(String valeur, String sinon) {
        String t = valeur == null || valeur.isBlank() ? sinon : valeur.trim();
        return t.length() > 100 ? t.substring(0, 100) : t;
    }

    @Transactional(readOnly = true)
    public UtilisateurResponse getById(Long id) {
        Utilisateur u = findOrThrow(id);
        return toResponse(u, acces.proprietaireOuAdmin(id));
    }

    @Transactional(readOnly = true)
    public UtilisateurResponse moi() {
        Utilisateur u = acces.courant();
        if (u == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Aucun compte Guidini associé à ce jeton.");
        }
        return toResponse(findOrThrow(u.getIdUtilisateur()), true);
    }

    @Transactional(readOnly = true)
    public List<UtilisateurResponse> getAll() {
        return repository.findAll().stream().map(u -> toResponse(u, true)).toList();
    }

    public UtilisateurResponse update(Long id, UtilisateurRequest req) {
        Utilisateur u = findOrThrow(id);
        boolean admin = acces.estAdmin();
        if (!admin && req.role() != u.getRole()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Vous ne pouvez pas changer le rôle");
        }
        if (req.role() == Role.ADMIN && u.getRole() != Role.ADMIN && !admin) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Seul un administrateur peut attribuer le rôle ADMIN");
        }
        if (repository.existsByEmailAndIdUtilisateurNot(req.email(), id)) {
            throw new EmailAlreadyUsedException(req.email());
        }
        boolean roleChange = req.role() != u.getRole();
        boolean profilChange = !req.email().equals(u.getEmail()) || !req.nom().equals(u.getNom())
                || !req.prenom().equals(u.getPrenom());
        u.setNom(req.nom());
        u.setPrenom(req.prenom());
        u.setEmail(req.email());
        u.setTelephone(req.telephone());
        u.setRole(req.role());
        Utilisateur sauve = repository.saveAndFlush(u);

        if (u.getKeycloakId() != null) {
            if (profilChange) {
                keycloak.mettreAJourProfil(u.getKeycloakId(), u.getEmail(), u.getPrenom(), u.getNom(), id);
            }
            if (roleChange) {
                keycloak.changerRole(u.getKeycloakId(), u.getRole());
            }
            // Le mot de passe n'est plus stocke ici : il est transmis a Keycloak.
            if (req.motDePasse() != null && !req.motDePasse().isBlank()) {
                keycloak.reinitialiserMotDePasse(u.getKeycloakId(), req.motDePasse(), false);
            }
        }
        return toResponse(sauve, true);
    }

    public void delete(Long id) {
        Utilisateur u = findOrThrow(id);
        String keycloakId = u.getKeycloakId();
        repository.delete(u);
        if (keycloakId != null) {
            apresValidation(() -> keycloak.supprimerSilencieux(keycloakId));
        }
    }

    /** Suspension, desactivation ou reactivation par un administrateur ; Keycloak est synchronise immediatement. */
    public UtilisateurResponse changerStatut(Long id, StatutUtilisateur nouveau) {
        Utilisateur u = findOrThrow(id);
        if (nouveau != StatutUtilisateur.ACTIF && nouveau != StatutUtilisateur.SUSPENDU
                && nouveau != StatutUtilisateur.DESACTIVE) {
            throw new InvalidOperationException(
                    "Statut modifiable ici : ACTIF, SUSPENDU ou DESACTIVE (la validation passe par les documents).");
        }
        if (id.equals(acces.idCourant())) {
            throw new InvalidOperationException("Un administrateur ne peut pas modifier son propre statut.");
        }
        StatutUtilisateur ancien = u.getStatut();
        u.setStatut(nouveau);
        Utilisateur sauve = repository.saveAndFlush(u);
        if (nouveau != ancien) {
            journal.noter(typeAction(ancien, nouveau), sauve, null);
        }
        if (u.getKeycloakId() != null) {
            keycloak.definirActif(u.getKeycloakId(), nouveau == StatutUtilisateur.ACTIF);
        }
        return toResponse(sauve, true);
    }

    private static TypeActionAdmin typeAction(StatutUtilisateur ancien, StatutUtilisateur nouveau) {
        boolean jamaisAccepte = ancien == StatutUtilisateur.EN_ATTENTE_VALIDATION || ancien == StatutUtilisateur.REFUSE;
        return switch (nouveau) {
            case ACTIF -> jamaisAccepte ? TypeActionAdmin.COMPTE_ACCEPTE : TypeActionAdmin.COMPTE_REACTIVE;
            case SUSPENDU -> TypeActionAdmin.COMPTE_SUSPENDU;
            default -> jamaisAccepte ? TypeActionAdmin.COMPTE_REFUSE : TypeActionAdmin.COMPTE_DESACTIVE;
        };
    }

    private void creerProfilInitial(Utilisateur u, UtilisateurRequest req) {
        Long id = u.getIdUtilisateur();
        switch (u.getRole()) {
            case TOURISTE -> {
                if (req.profilTouriste() != null) profilTouristeService.create(id, req.profilTouriste());
            }
            case PRESTATAIRE -> {
                if (req.prestataire() == null) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "La raison sociale de l'agence est obligatoire");
                }
                prestataireService.create(id, req.prestataire());
            }
            case GUIDE, CHAUFFEUR -> {
                if (req.profilProfessionnel() != null) profilProfessionnelService.create(id, req.profilProfessionnel());
            }
            default -> { /* ADMIN : pas de profil */ }
        }
    }
    // Touriste / Admin : actif direct. Guide / Chauffeur / Prestataire : validation des documents d'abord.
    private StatutUtilisateur statutInitial(Role role) {
        return (role == Role.TOURISTE || role == Role.ADMIN)
                ? StatutUtilisateur.ACTIF
                : StatutUtilisateur.EN_ATTENTE_VALIDATION;
    }

    /** Si la transaction MySQL ne se termine pas par un commit, le compte Keycloak cree est supprime. */
    private void compenserSiEchecMysql(String keycloakId) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCompletion(int status) {
                    if (status != STATUS_COMMITTED) {
                        LOG.warn("Transaction MySQL annulee : suppression du compte Keycloak cree (compensation).");
                        keycloak.supprimerSilencieux(keycloakId);
                    }
                }
            });
        }
    }

    private void apresValidation(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    private Utilisateur findOrThrow(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Utilisateur introuvable : " + id));
    }

    /** Email et telephone ne sont visibles que par le proprietaire du compte et par un administrateur. */
    private UtilisateurResponse toResponse(Utilisateur u, boolean complet) {
        return new UtilisateurResponse(u.getIdUtilisateur(), u.getNom(), u.getPrenom(),
                complet ? u.getEmail() : null, complet ? u.getTelephone() : null,
                u.getRole(), u.getStatut(), u.getDateCreation(), u.getDateMaj());
    }
}
