package com.guideme.ms1users.service;

import com.guideme.ms1users.client.PublicationClient;
import com.guideme.ms1users.client.ReservationClient;
import com.guideme.ms1users.dto.EvenementHistorique;
import com.guideme.ms1users.dto.HistoriqueAdminResponse;
import com.guideme.ms1users.dto.HistoriqueUtilisateurDto;
import com.guideme.ms1users.dto.PublicationDto;
import com.guideme.ms1users.dto.ReservationDto;
import com.guideme.ms1users.entity.ActionAdmin;
import com.guideme.ms1users.entity.DocumentProfessionnel;
import com.guideme.ms1users.entity.StatutVerification;
import com.guideme.ms1users.entity.TypeActionAdmin;
import com.guideme.ms1users.entity.TypeDocument;
import com.guideme.ms1users.entity.Utilisateur;
import com.guideme.ms1users.repository.ActionAdminRepository;
import com.guideme.ms1users.repository.DocumentProfessionnelRepository;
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
import java.util.function.Function;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Historique de chaque compte : reservations (MS3), produits et offres (MS2), documents et decisions des
 * administrateurs (MS1). Si MS2 ou MS3 est arrete, la page reste disponible sans ses lignes.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class HistoriqueAdminService {

    private final UtilisateurRepository repository;
    private final DocumentProfessionnelRepository documents;
    private final ActionAdminRepository actions;
    private final ReservationClient reservationClient;
    private final PublicationClient publicationClient;

    public HistoriqueAdminResponse getHistoriqueGlobal() {
        List<String> indisponibles = new ArrayList<>();
        List<ReservationDto> reservations = lire("reservations (MS3)", reservationClient::toutes, indisponibles);
        List<PublicationDto> publications = lire("produits et offres (MS2)",
                () -> Stream.concat(publicationClient.produits().stream(), publicationClient.offres().stream()).toList(),
                indisponibles);
        List<ActionAdmin> decisions = actions.findAll();

        Sources sources = new Sources(
                grouper(reservations, ReservationDto::idClient),
                grouper(publications, PublicationDto::proprietaireId),
                grouper(publications, PublicationDto::validatedBy),
                grouper(documents.findAll(), d -> d.getUtilisateur().getIdUtilisateur()),
                grouper(decisions, ActionAdmin::getIdAdmin),
                grouper(decisions, ActionAdmin::getIdUtilisateur));

        List<HistoriqueUtilisateurDto> lignes = repository.findAll().stream()
                .map(u -> ligne(u, sources))
                .sorted(Comparator.comparing(HistoriqueUtilisateurDto::derniereActivite,
                        Comparator.nullsLast(Comparator.<LocalDateTime>reverseOrder())))
                .toList();

        return new HistoriqueAdminResponse(lignes, indisponibles);
    }

    private record Sources(
            Map<Long, List<ReservationDto>> reservations,
            Map<Long, List<PublicationDto>> publications,
            Map<Long, List<PublicationDto>> publicationsTraitees,
            Map<Long, List<DocumentProfessionnel>> documents,
            Map<Long, List<ActionAdmin>> decisionsPrises,
            Map<Long, List<ActionAdmin>> decisionsRecues) {}

    private HistoriqueUtilisateurDto ligne(Utilisateur u, Sources s) {
        Long id = u.getIdUtilisateur();
        List<ReservationDto> reservations = s.reservations().getOrDefault(id, List.of());
        List<DocumentProfessionnel> docs = s.documents().getOrDefault(id, List.of());

        // Ce que la personne a fait elle-meme.
        List<EvenementHistorique> faits = new ArrayList<>();
        faits.add(new EvenementHistorique("Compte créé", null, u.getDateCreation()));
        s.publications().getOrDefault(id, List.of()).forEach(p -> faits.add(creation(p)));
        docs.forEach(d -> faits.add(new EvenementHistorique("Document déposé", nom(d.getTypeDocument()), d.getDateDepot())));
        s.decisionsPrises().getOrDefault(id, List.of()).forEach(a -> faits.add(new EvenementHistorique(
                a.getType().libelle(), avec(a.getNomUtilisateur(), a.getDetail()), a.getDateAction())));
        s.publicationsTraitees().getOrDefault(id, List.of()).forEach(p -> faits.add(traitement(p)));

        // Ce qui a ete decide pour elle. Les decisions sur les documents se lisent sur les documents eux-memes.
        List<EvenementHistorique> recus = new ArrayList<>();
        docs.stream().filter(d -> d.getStatutVerification() != StatutVerification.EN_ATTENTE).forEach(d -> recus.add(
                new EvenementHistorique(d.getStatutVerification() == StatutVerification.VALIDE
                        ? TypeActionAdmin.DOCUMENT_VALIDE.libelle() : TypeActionAdmin.DOCUMENT_REFUSE.libelle(),
                        avec(nom(d.getTypeDocument()), d.getMotifRefus()), d.getDateVerification())));
        s.decisionsRecues().getOrDefault(id, List.of()).stream().filter(a -> !a.getType().surDocument()).forEach(a ->
                recus.add(new EvenementHistorique(a.getType().libelle(), a.getDetail(), a.getDateAction())));

        LocalDateTime derniere = Stream.concat(reservations.stream().map(ReservationDto::dateReservation),
                        faits.stream().map(EvenementHistorique::date))
                .filter(Objects::nonNull)
                .max(Comparator.naturalOrder())
                .orElse(null);
        List<EvenementHistorique> evenements = Stream.concat(faits.stream(), recus.stream())
                .sorted(Comparator.comparing(EvenementHistorique::date,
                        Comparator.nullsLast(Comparator.<LocalDateTime>reverseOrder())))
                .toList();
        return new HistoriqueUtilisateurDto(id, u.getNom(), u.getPrenom(), u.getEmail(),
                u.getRole().name(), u.getStatut().name(), reservations.size(), derniere, reservations, evenements);
    }

    private static EvenementHistorique creation(PublicationDto p) {
        String action = p.categorie() == null ? "Offre créée"
                : "CIRCUIT".equals(p.categorie()) ? "Circuit créé" : "Activité créée";
        return new EvenementHistorique(action, avec(p.titre(), statut(p.statut())), p.createdAt());
    }

    /** MS2 garde l'administrateur qui a traite la publication, mais pas la date de sa decision. */
    private static EvenementHistorique traitement(PublicationDto p) {
        return "REFUSEE".equals(p.statut())
                ? new EvenementHistorique("Publication refusée", avec(p.titre(), p.motifRefus()), null)
                : new EvenementHistorique("Publication validée", p.titre(), null);
    }

    private static String statut(String statut) {
        return switch (statut == null ? "" : statut) {
            case "BROUILLON" -> "brouillon";
            case "EN_ATTENTE" -> "en attente de validation";
            case "PUBLIEE" -> "publiée";
            case "REFUSEE" -> "refusée";
            case "ARCHIVEE" -> "archivée";
            default -> statut;
        };
    }

    static String nom(TypeDocument type) {
        return switch (type) {
            case CIN -> "CIN";
            case PASSEPORT -> "Passeport";
            case CARTE_PRO_GUIDE -> "Carte professionnelle de guide";
            case PERMIS_CONDUIRE -> "Permis de conduire";
            case LICENCE_TRANSPORT -> "Licence de transport";
            case CARTE_GRISE -> "Carte grise";
            case ASSURANCE -> "Assurance";
            case LICENCE_AGENCE -> "Licence d'agence";
            case REGISTRE_COMMERCE -> "Registre de commerce";
        };
    }

    private static String avec(String texte, String precision) {
        return precision == null || precision.isBlank() ? texte : texte + " — " + precision;
    }

    private static <T> List<T> lire(String source, Supplier<List<T>> appel, List<String> indisponibles) {
        try {
            return appel.get();
        } catch (RuntimeException e) {
            log.warn("Historique global, source indisponible : {} : {}", source, e.getMessage());
            indisponibles.add(source);
            return List.of();
        }
    }

    private static <T> Map<Long, List<T>> grouper(List<T> elements, Function<T, Long> cle) {
        return elements.stream().filter(e -> cle.apply(e) != null).collect(Collectors.groupingBy(cle));
    }
}
