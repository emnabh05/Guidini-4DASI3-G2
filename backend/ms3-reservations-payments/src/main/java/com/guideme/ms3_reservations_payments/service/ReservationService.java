package com.guideme.ms3_reservations_payments.service;

import com.guideme.ms3_reservations_payments.client.Ms2CatalogueClient;
import com.guideme.ms3_reservations_payments.client.dto.OffreCatalogueResponse;
import com.guideme.ms3_reservations_payments.client.dto.ProduitCatalogueResponse;
import com.guideme.ms3_reservations_payments.dto.DisponibiliteResponse;
import com.guideme.ms3_reservations_payments.dto.BilletPublicResponse;
import com.guideme.ms3_reservations_payments.dto.ParticipantsRequest;
import com.guideme.ms3_reservations_payments.dto.ReservationRequest;
import com.guideme.ms3_reservations_payments.dto.ReservationResponse;
import com.guideme.ms3_reservations_payments.dto.ReservationModificationResponse;
import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.entity.Paiement;
import com.guideme.ms3_reservations_payments.enums.StatutPaiement;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import com.guideme.ms3_reservations_payments.enums.ModePaiement;
import com.guideme.ms3_reservations_payments.exception.BadRequestException;
import com.guideme.ms3_reservations_payments.exception.ConflictException;
import com.guideme.ms3_reservations_payments.exception.ResourceNotFoundException;
import com.guideme.ms3_reservations_payments.exception.ServiceUnavailableException;
import com.guideme.ms3_reservations_payments.exception.ForbiddenException;
import com.guideme.ms3_reservations_payments.repository.ReservationRepository;
import feign.FeignException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.guideme.ms3_reservations_payments.repository.PaiementRepository;
import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.time.LocalDate;
import java.time.Year;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Supplier;
import com.guideme.ms3_reservations_payments.messaging.ReservationEventPublisher;

@Service
@RequiredArgsConstructor
public class ReservationService {

    private final ReservationRepository reservationRepository;
    private final PaiementRepository paiementRepository;
    private final Ms2CatalogueClient ms2CatalogueClient;
    private final ReservationEventPublisher eventPublisher;

    @Value("${ms3.echeance-heures:72}")
    private long echeanceHeures;

    @Transactional
    public ReservationResponse creerReservation(ReservationRequest req) {
        verifierCible(req);
        verifierParticipants(req.participants(), req.nombrePlaces());
        DisponibiliteResponse disponibilite = calculerDisponibilite(
                req.typeReservation(), req.idActivite(), req.idOffre());
        if (req.nombrePlaces() > disponibilite.placesDisponibles()) {
            throw new ConflictException("Places insuffisantes : " + disponibilite.placesDisponibles()
                    + " disponible(s), " + req.nombrePlaces() + " demandée(s)");
        }

        int adultes = req.nombreAdultes() == null ? req.nombrePlaces() : req.nombreAdultes();
        int enfants = req.nombreEnfants() == null ? 0 : req.nombreEnfants();
        if (adultes < 1 || enfants < 0 || adultes + enfants != req.nombrePlaces()) {
            throw new BadRequestException("Le nombre d'adultes et d'enfants doit correspondre au nombre de places.");
        }
        LocalDateTime dateExperience = disponibilite.datePrevue() == null
                ? (req.typeReservation() == TypeReservation.OFFRE ? req.dateExperience() : null)
                : disponibilite.datePrevue().atTime(12, 0);
        if (dateExperience != null && dateExperience.toLocalDate().isBefore(LocalDate.now())) {
            throw new BadRequestException("La date de l'experience doit etre aujourd'hui ou dans le futur.");
        }
        BigDecimal prixEnfant = disponibilite.prixEnfant() == null
                ? disponibilite.prixUnitaire() : disponibilite.prixEnfant();
        BigDecimal montant = disponibilite.prixUnitaire().multiply(BigDecimal.valueOf(adultes))
                .add(prixEnfant.multiply(BigDecimal.valueOf(enfants)));

        Reservation reservation = Reservation.builder()
                .idClient(req.idClient())
                .typeReservation(req.typeReservation())
                .idActivite(req.idActivite())
                .idOffre(req.idOffre())
                .nombrePlaces(req.nombrePlaces())
                .nombreAdultes(adultes)
                .nombreEnfants(enfants)
                .participants(new ArrayList<>(req.participants()))
                .montantTotal(montant)
                .dateExperience(dateExperience)
                .dateExpiration(LocalDateTime.now().plusMinutes(expirationMinutes))
                .statut(StatutReservation.EN_ATTENTE_PAIEMENT)
                .build();
        reservation = reservationRepository.save(reservation);
        reservation.setNumeroReservation("GDN-" + Year.now().getValue() + "-"
                + String.format("%05d", reservation.getIdReservation()));
        reservation = reservationRepository.save(reservation);
        paiementRepository.save(Paiement.builder()
                .idReservation(reservation.getIdReservation())
                .montant(reservation.getMontantTotal())
                .statut(StatutPaiement.EN_ATTENTE)
                .build());
        return toResponse(reservation);
    }

    @Transactional(readOnly = true)
    public DisponibiliteResponse getDisponibilite(TypeReservation typeReservation,
                                                   Long idActivite,
                                                   Long idOffre) {
        verifierCible(typeReservation, idActivite, idOffre);
        return calculerDisponibilite(typeReservation, idActivite, idOffre);
    }

    private DisponibiliteResponse calculerDisponibilite(TypeReservation typeReservation,
                                                         Long idActivite,
                                                         Long idOffre) {
        BigDecimal prixUnitaire;
        BigDecimal prixEnfant = null;
        LocalDate datePrevue = null;
        long capaciteTotale;
        long placesReservees;
        List<StatutReservation> statutsOccupants = List.of(
                StatutReservation.EN_ATTENTE_PAIEMENT,
                StatutReservation.CONFIRMEE);

        if (typeReservation == TypeReservation.ACTIVITE) {
            ProduitCatalogueResponse produit = appelerMs2(
                    () -> ms2CatalogueClient.getProduitPublie(idActivite),
                    "activité " + idActivite);
            prixUnitaire = exigerPrix(produit.prixAdulte(), "activité " + idActivite);
            capaciteTotale = exigerCapacite(produit.capaciteMax(), "activité " + idActivite);
            prixEnfant = produit.prixEnfant();
            datePrevue = produit.datePrevue();
            placesReservees = reservationRepository.sommePlacesReserveesPourActivite(
                    TypeReservation.ACTIVITE, idActivite, statutsOccupants);
        } else {
            OffreCatalogueResponse offre = appelerMs2(
                    () -> ms2CatalogueClient.getOffrePubliee(idOffre),
                    "offre " + idOffre);
            prixUnitaire = exigerPrix(offre.prixGlobal(), "offre " + idOffre);
            capaciteTotale = capaciteOffre(offre, idOffre);
            placesReservees = reservationRepository.sommePlacesReserveesPourOffre(
                    TypeReservation.OFFRE, idOffre, statutsOccupants);
        }

        long placesDisponibles = Math.max(0, capaciteTotale - placesReservees);
        return new DisponibiliteResponse(typeReservation, idActivite, idOffre, prixUnitaire,
                prixEnfant, datePrevue,
                capaciteTotale, placesReservees, placesDisponibles);
    }

    private <T> T appelerMs2(Supplier<T> appel, String ressource) {
        try {
            T resultat = appel.get();
            if (resultat == null) {
                throw new ServiceUnavailableException("MS2 n'a retourné aucune donnée pour " + ressource);
            }
            return resultat;
        } catch (FeignException.NotFound ex) {
            throw new ResourceNotFoundException("Publication MS2 introuvable pour " + ressource);
        } catch (FeignException ex) {
            throw new ServiceUnavailableException("MS2 est indisponible pour consulter " + ressource);
        }
    }

    private BigDecimal exigerPrix(BigDecimal prix, String ressource) {
        if (prix == null || prix.signum() < 0) {
            throw new ServiceUnavailableException("MS2 ne fournit pas de prix valide pour " + ressource);
        }
        return prix;
    }

    private long exigerCapacite(Integer capacite, String ressource) {
        if (capacite == null || capacite <= 0) {
            throw new ServiceUnavailableException("MS2 ne fournit pas de capacité valide pour " + ressource);
        }
        return capacite;
    }

    private long capaciteOffre(OffreCatalogueResponse offre, Long idOffre) {
        if (offre.produits() == null || offre.produits().isEmpty()) {
            throw new ServiceUnavailableException("L'offre " + idOffre + " ne contient aucun produit capacitaire");
        }
        // MS2 ne définit pas de capacité propre à une offre : on applique celle du produit le plus limité.
        return offre.produits().stream()
                .map(ProduitCatalogueResponse::capaciteMax)
                .map(capacite -> exigerCapacite(capacite, "produit de l'offre " + idOffre))
                .min(Long::compareTo)
                .orElseThrow(() -> new ServiceUnavailableException(
                        "Impossible de déterminer la capacité de l'offre " + idOffre));
    }

    @Transactional
    public ReservationResponse getReservation(Long id) {
        Reservation reservation = trouver(id);
        assurerJetonBillet(reservation);
        return toResponse(reservation);
    }

    @Transactional
    public List<ReservationResponse> getReservationsClient(Long idClient) {
        List<Reservation> reservations = reservationRepository.findByIdClient(idClient);
        reservations.forEach(this::assurerJetonBillet);
        return reservations.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public BilletPublicResponse getBilletPublic(String jeton) {
        Reservation reservation = reservationRepository.findByJetonBillet(jeton)
                .filter(r -> r.getStatut() == StatutReservation.CONFIRMEE)
                .orElseThrow(() -> new ResourceNotFoundException("Billet introuvable ou réservation non confirmée."));
        Paiement paiement = paiementRepository
                .findFirstByIdReservationOrderByDatePaiementDesc(reservation.getIdReservation()).orElse(null);
        List<Paiement> paiementsValides = paiementRepository.findByIdReservationAndStatut(
                reservation.getIdReservation(), StatutPaiement.VALIDE);
        BigDecimal don = paiementsValides.stream().map(Paiement::getMontantDon)
                .filter(Objects::nonNull).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal montantPaye = paiementsValides.stream()
                .map(p -> p.getMontant().subtract(p.getMontantDon() == null ? BigDecimal.ZERO : p.getMontantDon())
                        .max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal reste = reservation.getMontantTotal().subtract(montantPaye).max(BigDecimal.ZERO);
        return new BilletPublicResponse(reservation.getNumeroReservation(), reservation.getTypeReservation(),
                reservation.getIdActivite(), reservation.getIdOffre(), reservation.getNombrePlaces(),
                List.copyOf(reservation.getParticipants()), reservation.getMontantTotal(), reservation.getDateExperience(),
                paiement == null ? null : paiement.getStatut(), paiement == null ? null : paiement.getMode(),
                montantPaye, reste, paiement != null && paiement.isArrondiAccepte(), don);
    }

    private void assurerJetonBillet(Reservation reservation) {
        if (reservation.getJetonBillet() == null || reservation.getJetonBillet().isBlank()) {
            reservation.setJetonBillet(java.util.UUID.randomUUID().toString());
            reservationRepository.save(reservation);
        }
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> getReservationsPrestataire(Long idPrestataire) {
        if (idPrestataire == null) {
            throw new ForbiddenException("Identifiant du prestataire introuvable dans le jeton.");
        }
        Map<Long, Long> proprietairesProduits = new HashMap<>();
        Map<Long, Long> proprietairesOffres = new HashMap<>();
        return reservationRepository.findAll().stream()
                .filter(reservation -> appartientAuPrestataire(reservation, idPrestataire,
                        proprietairesProduits, proprietairesOffres))
                .sorted(Comparator.comparing(Reservation::getDateReservation,
                        Comparator.nullsLast(Comparator.reverseOrder())))
                .map(this::toResponse)
                .toList();
    }

    private boolean appartientAuPrestataire(Reservation reservation, Long idPrestataire,
                                             Map<Long, Long> proprietairesProduits,
                                             Map<Long, Long> proprietairesOffres) {
        try {
            if (reservation.getTypeReservation() == TypeReservation.ACTIVITE && reservation.getIdActivite() != null) {
                Long proprietaire = proprietairesProduits.computeIfAbsent(reservation.getIdActivite(), id ->
                        appelerMs2(() -> ms2CatalogueClient.getProduitPublie(id), "activité " + id).proprietaireId());
                return Objects.equals(proprietaire, idPrestataire);
            }
            if (reservation.getTypeReservation() == TypeReservation.OFFRE && reservation.getIdOffre() != null) {
                Long proprietaire = proprietairesOffres.computeIfAbsent(reservation.getIdOffre(), id ->
                        appelerMs2(() -> ms2CatalogueClient.getOffrePubliee(id), "offre " + id).proprietaireId());
                return Objects.equals(proprietaire, idPrestataire);
            }
        } catch (ResourceNotFoundException nonPubliee) {
            // Une publication retiree du catalogue n'est jamais exposee a une autre agence.
            return false;
        }
        return false;
    }

    @Transactional
    public ReservationModificationResponse modifierParticipants(Long id, ParticipantsRequest req) {
        Reservation reservation = trouver(id);
        if (reservation.getStatut() == StatutReservation.ANNULEE
                || reservation.getStatut() == StatutReservation.EXPIREE) {
            throw new ConflictException("Impossible de modifier une réservation " + reservation.getStatut());
        }
        if (reservation.getDateExperience() != null && LocalDateTime.now().isAfter(reservation.getDateExperience())) {
            throw new ConflictException("Une expérience déjà passée ne peut plus être modifiée.");
        }
        TypeReservation type = req.typeReservation() == null ? reservation.getTypeReservation() : req.typeReservation();
        Long idActivite = req.typeReservation() == null ? reservation.getIdActivite() : req.idActivite();
        Long idOffre = req.typeReservation() == null ? reservation.getIdOffre() : req.idOffre();
        verifierCible(type, idActivite, idOffre);

        int placesActuelles = reservation.getNombrePlaces();
        int enfantsActuels = reservation.getNombreEnfants() == null ? 0 : reservation.getNombreEnfants();
        int adultesActuels = reservation.getNombreAdultes() == null
                ? placesActuelles - enfantsActuels : reservation.getNombreAdultes();
        int nombreAdultes = req.nombreAdultes() == null ? adultesActuels : req.nombreAdultes();
        int nombreEnfants = req.nombreEnfants() == null ? enfantsActuels : req.nombreEnfants();
        int nouvellesPlaces = req.participants().size();

        if (nombreAdultes < 1 || nombreEnfants < 0 || nombreAdultes + nombreEnfants != nouvellesPlaces) {
            throw new BadRequestException("Le nombre d'adultes et d'enfants doit correspondre au nombre de voyageurs.");
        }
        if (nouvellesPlaces < placesActuelles || nombreEnfants < enfantsActuels || nombreAdultes < adultesActuels) {
            throw new ConflictException("Cette modification permet d'ajouter des voyageurs, mais pas d'en supprimer.");
        }
        DisponibiliteResponse disponibilite = calculerDisponibilite(type, idActivite, idOffre);
        boolean memeCible = reservation.getTypeReservation() == type
                && Objects.equals(reservation.getIdActivite(), idActivite)
                && Objects.equals(reservation.getIdOffre(), idOffre);
        long placesAReserver = memeCible ? Math.max(0, nouvellesPlaces - placesActuelles) : nouvellesPlaces;
        if (placesAReserver > disponibilite.placesDisponibles()) {
            throw new ConflictException("Places insuffisantes pour cette expérience : "
                    + disponibilite.placesDisponibles() + " disponible(s).");
        }
        verifierParticipants(req.participants(), nouvellesPlaces);

        BigDecimal ancienMontant = reservation.getMontantTotal();
        BigDecimal prixEnfant = disponibilite.prixEnfant() == null
                ? disponibilite.prixUnitaire() : disponibilite.prixEnfant();
        BigDecimal nouveauMontant = disponibilite.prixUnitaire().multiply(BigDecimal.valueOf(nombreAdultes))
                .add(prixEnfant.multiply(BigDecimal.valueOf(nombreEnfants)));
        LocalDateTime nouvelleDate = disponibilite.datePrevue() == null
                ? (memeCible ? reservation.getDateExperience() : null)
                : disponibilite.datePrevue().atTime(12, 0);
        if (nouvelleDate != null && nouvelleDate.toLocalDate().isBefore(LocalDate.now())) {
            throw new BadRequestException("La date de l'expérience doit être aujourd'hui ou dans le futur.");
        }

        BigDecimal montantRegle = paiementRepository.findByIdReservation(id).stream()
                .filter(p -> p.getStatut() == StatutPaiement.VALIDE)
                .map(p -> p.getMontant().subtract(p.getMontantDon() == null ? BigDecimal.ZERO : p.getMontantDon()).max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal resteAvant = ancienMontant.subtract(montantRegle).max(BigDecimal.ZERO);
        BigDecimal resteApres = nouveauMontant.subtract(montantRegle).max(BigDecimal.ZERO);
        BigDecimal supplementPrecedent = reservation.getMontantSupplementaireEnAttente() == null
                ? BigDecimal.ZERO : reservation.getMontantSupplementaireEnAttente();
        BigDecimal supplement = reservation.getStatut() == StatutReservation.CONFIRMEE
                ? resteApres.subtract(resteAvant.subtract(supplementPrecedent).max(BigDecimal.ZERO)).max(BigDecimal.ZERO)
                : BigDecimal.ZERO;
        BigDecimal remboursement = reservation.getStatut() == StatutReservation.CONFIRMEE
                ? montantRegle.subtract(nouveauMontant).max(BigDecimal.ZERO) : BigDecimal.ZERO;

        reservation.setTypeReservation(type);
        reservation.setIdActivite(idActivite);
        reservation.setIdOffre(idOffre);
        reservation.setNombrePlaces(nouvellesPlaces);
        reservation.setNombreAdultes(nombreAdultes);
        reservation.setNombreEnfants(nombreEnfants);
        reservation.setMontantTotal(nouveauMontant);
        reservation.setDateExperience(nouvelleDate);
        recalculerEcheance(reservation, nouvelleDate);
        reservation.setMontantSupplementaireEnAttente(reservation.getStatut() == StatutReservation.CONFIRMEE
                ? supplement : BigDecimal.ZERO.setScale(3));
        reservation.setMontantRemboursementEnAttente(remboursement.signum() > 0 ? remboursement : null);
        reservation.setDateRemboursementPrevue(remboursement.signum() > 0 ? LocalDateTime.now().plusHours(24) : null);
        reservation.getParticipants().clear();
        reservation.getParticipants().addAll(req.participants());
        ReservationResponse maj = toResponse(reservationRepository.save(reservation));
        BigDecimal montantAPayerMaintenant = reservation.getStatut() == StatutReservation.CONFIRMEE
                ? supplement
                : (nouveauMontant.compareTo(ancienMontant) == 0 ? BigDecimal.ZERO : nouveauMontant);
        return new ReservationModificationResponse(maj, montantAPayerMaintenant, remboursement);
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> getReservations(StatutReservation statut) {
        List<Reservation> reservations = (statut == null)
                ? reservationRepository.findAll()
                : reservationRepository.findByStatut(statut);
        return reservations.stream().map(this::toResponse).toList();
    }

    public BigDecimal calculerMontant(BigDecimal prixUnitaire, int nombrePlaces) {
        return prixUnitaire.multiply(BigDecimal.valueOf(nombrePlaces));
    }

    @Value("${ms3.expiration-minutes:15}")
    private long expirationMinutes;

    @Transactional
    public ReservationResponse annulerReservation(Long id, Long utilisateurId, String motif) {
        Reservation reservation = trouver(id);
        if (utilisateurId == null || reservation.getIdClient() == null
                || !reservation.getIdClient().equals(utilisateurId)) {
            throw new ForbiddenException("Cette reservation n'appartient pas a l'utilisateur connecte.");
        }
        if (reservation.getStatut() != StatutReservation.CONFIRMEE
                && reservation.getStatut() != StatutReservation.EN_ATTENTE_PAIEMENT) {
            throw new ConflictException("Reservation deja annulee ou expiree.");
        }
        if (reservation.getDateExperience() != null && LocalDateTime.now().isAfter(reservation.getDateExperience())) {
            throw new BadRequestException("Cette expérience est déjà passée; elle ne peut plus être annulée.");
        }

        List<Paiement> paiements = paiementRepository.findByIdReservation(id);
        boolean remboursementEffectue = paiements.stream().anyMatch(p -> p.getStatut() == StatutPaiement.VALIDE)
                && reservation.getDateExperience() != null
                && LocalDateTime.now().isBefore(reservation.getDateExperience().minusHours(48));
        if (remboursementEffectue) {
            paiements.stream().filter(p -> p.getStatut() == StatutPaiement.VALIDE)
                    .forEach(p -> MachineEtatsReservation.paiement(p, StatutPaiement.REMBOURSE));
        }
        reservation.setMotifAnnulation(motif == null || motif.isBlank() ? null : motif.trim());
        MachineEtatsReservation.reservation(reservation, StatutReservation.ANNULEE);
        reservationRepository.save(reservation);
        if (!paiements.isEmpty()) paiementRepository.saveAll(paiements);
        Paiement dernierPaiement = paiementRepository
                .findFirstByIdReservationOrderByDatePaiementDesc(id).orElse(null);
        eventPublisher.publierReservationAnnulee(reservation,
                dernierPaiement == null ? null : dernierPaiement.getStatut(), remboursementEffectue);
        // MS3 computes occupied places from EN_ATTENTE_PAIEMENT/CONFIRMEE only.
        // ANNULEE therefore releases them in the next availability calculation without changing MS2.
        return toResponse(reservation);
    }

    /** Le touriste avance son prélèvement ; il ne peut jamais le repousser après l'échéance (72 h avant). */
    @Transactional
    public ReservationResponse deplacerPrelevement(Long id, LocalDate date) {
        Reservation reservation = trouver(id);
        if (reservation.getStatut() != StatutReservation.CONFIRMEE || reservation.getDatePrelevement() == null
                || reservation.getDateExperience() == null) {
            throw new ConflictException("Aucun prélèvement n'est prévu pour cette réservation.");
        }
        LocalDate aujourdhui = LocalDate.now();
        if (date.isBefore(aujourdhui)) {
            throw new BadRequestException("La date du prélèvement ne peut pas être dans le passé.");
        }
        LocalDateTime limite = reservation.getDateExperience().minusHours(echeanceHeures);
        if (date.isAfter(limite.toLocalDate())) {
            throw new ConflictException("Le prélèvement doit avoir lieu au plus tard " + echeanceHeures
                    + " h avant l'activité.");
        }
        LocalDateTime nouvelleDate;
        if (date.equals(aujourdhui)) nouvelleDate = LocalDateTime.now();
        else if (date.equals(limite.toLocalDate())) nouvelleDate = limite;
        else nouvelleDate = date.atTime(12, 0);
        reservation.setDatePrelevement(nouvelleDate);
        return toResponse(reservationRepository.save(reservation));
    }

    private void recalculerEcheance(Reservation reservation, LocalDateTime dateExperience) {
        if (reservation.getStatut() != StatutReservation.CONFIRMEE) return;
        List<Paiement> paiements = paiementRepository.findByIdReservation(reservation.getIdReservation());
        boolean especesEnAttente = paiements.stream().anyMatch(p -> p.getMode() == ModePaiement.ESPECES
                && p.getStatut() == StatutPaiement.EN_ATTENTE);
        boolean acompteValide = paiements.stream().anyMatch(p -> p.isAcompte20()
                && p.getStatut() == StatutPaiement.VALIDE);
        // Sans date limite, l'attente concerne un supplément : la réservation déjà payée ne doit pas être annulée.
        if (especesEnAttente && reservation.getDateLimitePaiement() != null) {
            reservation.setDateLimitePaiement(reservation.calculerLimiteEspeces(echeanceHeures));
            reservation.setDatePrelevement(null);
        } else if (acompteValide) {
            reservation.setDateLimitePaiement(null);
            reservation.setDatePrelevement(dateExperience == null ? null : dateExperience.minusHours(echeanceHeures));
        }
    }
    @Transactional
    public void supprimerReservation(Long id) {
        Reservation reservation = trouver(id);
        if (reservation.getStatut() != StatutReservation.ANNULEE
                && reservation.getStatut() != StatutReservation.EXPIREE) {
            throw new ConflictException("Seule une réservation ANNULEE ou EXPIREE peut être supprimée");
        }
        paiementRepository.deleteAll(paiementRepository.findByIdReservation(id));
        reservationRepository.delete(reservation);
    }

    @Transactional
    public int expirerReservationsNonPayees() {
        List<Reservation> aExpirer = reservationRepository
                .findByStatutAndDateExpirationBefore(StatutReservation.EN_ATTENTE_PAIEMENT, LocalDateTime.now());
        aExpirer.forEach(r -> MachineEtatsReservation.reservation(r, StatutReservation.EXPIREE));
        reservationRepository.saveAll(aExpirer);
        return aExpirer.size();
    }

    private ReservationResponse toResponse(Reservation reservation) {
        Paiement paiement = paiementRepository
                .findFirstByIdReservationOrderByDatePaiementDesc(reservation.getIdReservation())
                .orElse(null);
        return ReservationResponse.from(reservation, paiement);
    }

    Reservation trouver(Long id) {
        return reservationRepository.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Réservation " + id + " introuvable"));
    }

    private void verifierCible(ReservationRequest req) {
        verifierCible(req.typeReservation(), req.idActivite(), req.idOffre());
    }

    private void verifierCible(TypeReservation typeReservation, Long idActivite, Long idOffre) {
        if (typeReservation == null) {
            throw new BadRequestException("typeReservation est obligatoire");
        }
        if (typeReservation == TypeReservation.ACTIVITE && idActivite == null) {
            throw new BadRequestException("idActivite est obligatoire pour une réservation d'activité");
        }
        if (typeReservation == TypeReservation.OFFRE && idOffre == null) {
            throw new BadRequestException("idOffre est obligatoire pour une réservation d'offre");
        }
    }

    private void verifierParticipants(List<String> participants, int nombrePlaces) {
        if (participants.size() != nombrePlaces) {
            throw new BadRequestException("Le nombre de participants (" + participants.size()
                    + ") doit être égal au nombre de places (" + nombrePlaces + ")");
        }
    }
}
