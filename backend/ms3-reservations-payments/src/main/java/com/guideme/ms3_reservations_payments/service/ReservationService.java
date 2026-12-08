package com.guideme.ms3_reservations_payments.service;

import com.guideme.ms3_reservations_payments.client.Ms2CatalogueClient;
import com.guideme.ms3_reservations_payments.client.dto.OffreCatalogueResponse;
import com.guideme.ms3_reservations_payments.client.dto.ProduitCatalogueResponse;
import com.guideme.ms3_reservations_payments.dto.DisponibiliteResponse;
import com.guideme.ms3_reservations_payments.dto.ParticipantsRequest;
import com.guideme.ms3_reservations_payments.dto.ReservationRequest;
import com.guideme.ms3_reservations_payments.dto.ReservationResponse;
import com.guideme.ms3_reservations_payments.entity.Reservation;
import com.guideme.ms3_reservations_payments.enums.StatutReservation;
import com.guideme.ms3_reservations_payments.enums.TypeReservation;
import com.guideme.ms3_reservations_payments.exception.BadRequestException;
import com.guideme.ms3_reservations_payments.exception.ConflictException;
import com.guideme.ms3_reservations_payments.exception.ResourceNotFoundException;
import com.guideme.ms3_reservations_payments.exception.ServiceUnavailableException;
import com.guideme.ms3_reservations_payments.repository.ReservationRepository;
import feign.FeignException;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.guideme.ms3_reservations_payments.dto.AnnulationResponse;
import com.guideme.ms3_reservations_payments.repository.PaiementRepository;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.function.Supplier;

@Service
@RequiredArgsConstructor
public class ReservationService {

    private final ReservationRepository reservationRepository;
    private final PaiementRepository paiementRepository;
    private final Ms2CatalogueClient ms2CatalogueClient;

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

        Reservation reservation = Reservation.builder()
                .idClient(req.idClient())
                .typeReservation(req.typeReservation())
                .idActivite(req.idActivite())
                .idOffre(req.idOffre())
                .nombrePlaces(req.nombrePlaces())
                .participants(new ArrayList<>(req.participants()))
                .montantTotal(calculerMontant(disponibilite.prixUnitaire(), req.nombrePlaces()))
                .statut(StatutReservation.EN_ATTENTE_PAIEMENT)
                .build();

        return ReservationResponse.from(reservationRepository.save(reservation));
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

    @Transactional(readOnly = true)
    public ReservationResponse getReservation(Long id) {
        return ReservationResponse.from(trouver(id));
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> getReservationsClient(Long idClient) {
        List<Reservation> reservations = reservationRepository.findByIdClient(idClient);
        if (reservations.isEmpty()) {
            throw new ResourceNotFoundException("Aucune réservation pour le client " + idClient);
        }
        return reservations.stream().map(ReservationResponse::from).toList();
    }

    @Transactional
    public ReservationResponse modifierParticipants(Long id, ParticipantsRequest req) {
        Reservation reservation = trouver(id);
        if (reservation.getStatut() == StatutReservation.ANNULEE
                || reservation.getStatut() == StatutReservation.EXPIREE) {
            throw new ConflictException("Impossible de modifier une réservation " + reservation.getStatut());
        }
        verifierParticipants(req.participants(), reservation.getNombrePlaces());
        reservation.getParticipants().clear();
        reservation.getParticipants().addAll(req.participants());
        return ReservationResponse.from(reservationRepository.save(reservation));
    }

    @Transactional(readOnly = true)
    public List<ReservationResponse> getReservations(StatutReservation statut) {
        List<Reservation> reservations = (statut == null)
                ? reservationRepository.findAll()
                : reservationRepository.findByStatut(statut);
        return reservations.stream().map(ReservationResponse::from).toList();
    }

    public BigDecimal calculerMontant(BigDecimal prixUnitaire, int nombrePlaces) {
        return prixUnitaire.multiply(BigDecimal.valueOf(nombrePlaces));
    }

    @Value("${ms3.expiration-minutes:15}")
    private long expirationMinutes;

    @Transactional
    public AnnulationResponse annulerReservation(Long id) {
        Reservation reservation = trouver(id);
        if (reservation.getStatut() == StatutReservation.ANNULEE
                || reservation.getStatut() == StatutReservation.EXPIREE) {
            throw new ConflictException("Réservation déjà " + reservation.getStatut());
        }

        int pourcentage = 0;
        if (reservation.getStatut() == StatutReservation.CONFIRMEE) {
            boolean dansLes24h = reservation.getDateReservation().plusHours(24).isAfter(LocalDateTime.now());
            pourcentage = dansLes24h ? 100 : 50;
        }
        BigDecimal rembourse = reservation.getMontantTotal()
                .multiply(BigDecimal.valueOf(pourcentage))
                .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP);

        reservation.annuler();
        reservationRepository.save(reservation);
        return new AnnulationResponse(reservation.getIdReservation(), reservation.getStatut(),
                pourcentage, rembourse);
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
        LocalDateTime limite = LocalDateTime.now().minusMinutes(expirationMinutes);
        List<Reservation> aExpirer = reservationRepository
                .findByStatutAndDateReservationBefore(StatutReservation.EN_ATTENTE_PAIEMENT, limite);
        aExpirer.forEach(Reservation::expirer);
        reservationRepository.saveAll(aExpirer);
        return aExpirer.size();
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
