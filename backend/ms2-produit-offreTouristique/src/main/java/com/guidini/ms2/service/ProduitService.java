package com.guidini.ms2.service;

import com.guidini.ms2.messaging.ProductEvent;
import com.guidini.ms2.messaging.ProductEventType;
import org.springframework.context.ApplicationEventPublisher;
import com.guidini.ms2.domain.*;
import com.guidini.ms2.exception.RessourceIntrouvableException;
import com.guidini.ms2.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDate;
import java.util.List;
import java.util.Objects;

/**
 * Operations metier. Les identifiants des acteurs doivent provenir du contexte
 * authentifie ; les autorisations administrateur seront raccordees avec JWT.
 */
@Service
@Transactional(readOnly = true)
public class ProduitService {
    private final ProduitRepository repository;
    private final ApplicationEventPublisher evenements;

    public ProduitService(ProduitRepository repository, ApplicationEventPublisher evenements) {
        this.repository = repository;
        this.evenements = evenements;
    }

    public Produit consulterProduit(Long id) {
        return repository.findById(id).orElseThrow(
                () -> new RessourceIntrouvableException("Produit introuvable : " + id));
    }

    public List<Produit> consulterPublications() {
        return repository.findByStatut(StatutPublication.PUBLIEE);
    }

    public Produit consulterPublication(Long id) {
        return repository.findByIdProduitAndStatut(id, StatutPublication.PUBLIEE).orElseThrow(
                () -> new RessourceIntrouvableException("Publication introuvable : " + id));
    }

    public List<Produit> consulterParProprietaire(Long proprietaireId) {
        return repository.findByProprietaireId(proprietaireId);
    }

    public List<Produit> consulterTout() {
        return repository.findAll();
    }

    public List<Produit> consulterDemandesPublication() {
        return repository.findByStatut(StatutPublication.EN_ATTENTE);
    }

    @Transactional
    public Produit creerProduit(Produit donnees, Long auteurId) {
        ValidationMetier.identifiant(auteurId);
        ValidationMetier.produit(donnees, false);
        Produit cible = new Produit();
        copierChamps(donnees, cible);
        cible.setCreatedBy(auteurId);
        cible.setProprietaireId(auteurId);
        for (EtapeCircuit e : donnees.getEtapes()) {
            cible.ajouterEtape(EtapeCircuitService.copierEtape(e));
        }
        return repository.save(cible);
    }

    @Transactional
    public Produit modifierProduit(Long id, Produit donnees) {
        return modifierProduit(id, donnees, false);
    }

    /** L'administrateur peut aussi corriger un produit publie : il reste publie et doit rester complet. */
    @Transactional
    public Produit modifierProduit(Long id, Produit donnees, boolean administrateur) {
        Produit cible = consulterProduit(id);
        boolean publie = administrateur && cible.getStatut() == StatutPublication.PUBLIEE;
        if (!publie) ValidationMetier.modifiable(cible.getStatut());
        ValidationMetier.produit(donnees, false);
        copierChamps(donnees, cible);
        ValidationMetier.produit(cible, publie);
        if (!publie) remettreEnBrouillon(cible);
        return repository.save(cible);
    }

    /** Remplace les champs et les etapes en une seule transaction. */
    @Transactional
    public Produit modifierAvecEtapes(Long id, Produit donnees) {
        return modifierAvecEtapes(id, donnees, false);
    }

    @Transactional
    public Produit modifierAvecEtapes(Long id, Produit donnees, boolean administrateur) {
        Produit cible = consulterProduit(id);
        boolean publie = administrateur && cible.getStatut() == StatutPublication.PUBLIEE;
        if (!publie) ValidationMetier.modifiable(cible.getStatut());
        ValidationMetier.produit(donnees, false);
        List.copyOf(cible.getEtapes()).forEach(cible::supprimerEtape);
        copierChamps(donnees, cible);
        donnees.getEtapes().forEach(e -> cible.ajouterEtape(EtapeCircuitService.copierEtape(e)));
        if (publie) ValidationMetier.produit(cible, true);
        else remettreEnBrouillon(cible);
        return repository.save(cible);
    }

    /** Change seulement la date : le statut de publication est conserve. Une date nulle retire le produit du calendrier. */
    @Transactional
    public Produit fixerDate(Long id, LocalDate date) {
        Produit cible = consulterProduit(id);
        cible.setDatePrevue(date);
        return repository.save(cible);
    }

    @Transactional
    public Produit dupliquerProduit(Long id, Long auteurId) {
        return creerProduit(consulterProduit(id), auteurId);
    }

    @Transactional
    public Produit archiverProduit(Long id) {
        Produit cible = consulterProduit(id);
        cible.setStatut(StatutPublication.ARCHIVEE);
        return repository.save(cible);
    }

    /** Suppression definitive (etapes comprises) : aucun evenement Kafka n'est emis. */
    @Transactional
    public void supprimerProduit(Long id) {
        Produit cible = consulterProduit(id);
        ValidationMetier.supprimable(cible.getStatut());
        if (repository.compterOffresIncluant(id) > 0) {
            throw new IllegalStateException(
                    "Produit inclus dans une offre : retirez-le de l'offre avant de le supprimer.");
        }
        repository.delete(cible);
    }

    @Transactional
    public Produit soumettreValidation(Long id) {
        Produit cible = consulterProduit(id);
        ValidationMetier.modifiable(cible.getStatut());
        ValidationMetier.produit(cible, true);
        cible.setStatut(StatutPublication.EN_ATTENTE);
        cible.setValidatedBy(null);
        cible.setMotifRefus(null);
        Produit enregistre = repository.save(cible);
        evenements.publishEvent(ProductEvent.soumission(ProductEventType.PRODUCT_SUBMITTED,
                ProductEvent.RESOURCE_PRODUCT, enregistre.getIdProduit(), enregistre.getTitre(),
                enregistre.getCategorie(), enregistre.getProprietaireId(), enregistre.getStatut()));
        return enregistre;
    }

    @Transactional
    public Produit accepterPublication(Long id, Long administrateurId) {
        ValidationMetier.identifiant(administrateurId);
        Produit cible = consulterProduit(id);
        ValidationMetier.enAttente(cible.getStatut());
        ValidationMetier.produit(cible, true);
        Produit publie = publier(cible, administrateurId);
        evenements.publishEvent(ProductEvent.decision(ProductEventType.PRODUCT_PUBLISHED,
                ProductEvent.RESOURCE_PRODUCT, publie.getIdProduit(), publie.getTitre(), publie.getCategorie(),
                administrateurId, publie.getProprietaireId(), publie.getStatut(), null));
        return publie;
    }

    @Transactional
    public Produit refuserPublication(Long id, Long administrateurId, String motif) {
        ValidationMetier.identifiant(administrateurId);
        ValidationMetier.texte(motif, "Motif du refus");
        Produit cible = consulterProduit(id);
        ValidationMetier.enAttente(cible.getStatut());
        cible.setStatut(StatutPublication.REFUSEE);
        cible.setValidatedBy(administrateurId);
        cible.setMotifRefus(motif.trim());
        Produit refuse = repository.save(cible);
        evenements.publishEvent(ProductEvent.decision(ProductEventType.PRODUCT_REFUSED,
                ProductEvent.RESOURCE_PRODUCT, refuse.getIdProduit(), refuse.getTitre(), refuse.getCategorie(),
                administrateurId, refuse.getProprietaireId(), refuse.getStatut(), refuse.getMotifRefus()));
        return refuse;
    }

    @Transactional
    public Produit publierDirectement(Long id, Long administrateurId) {
        ValidationMetier.identifiant(administrateurId);
        Produit cible = consulterProduit(id);
        boolean archive = cible.getStatut() == StatutPublication.ARCHIVEE;
        if (!archive) ValidationMetier.modifiable(cible.getStatut());
        boolean propreCreation = Objects.equals(cible.getCreatedBy(), administrateurId)
                && Objects.equals(cible.getProprietaireId(), administrateurId);
        // Un produit archive deja valide peut etre remis en ligne, meme s'il vient d'un prestataire.
        ValidationMetier.exiger(propreCreation || (archive && cible.getValidatedBy() != null),
                "La publication directe est reservee aux propres creations de l'administrateur.");
        ValidationMetier.produit(cible, true);
        return publier(cible, administrateurId);
    }

    private Produit publier(Produit cible, Long administrateurId) {
        cible.setStatut(StatutPublication.PUBLIEE);
        cible.setValidatedBy(administrateurId);
        cible.setMotifRefus(null);
        return repository.save(cible);
    }

    private void remettreEnBrouillon(Produit cible) {
        cible.setStatut(StatutPublication.BROUILLON);
        cible.setValidatedBy(null);
        cible.setMotifRefus(null);
    }

    // Seuls les champs editables sont copies : ni identite, ni audit, ni statut.
    private void copierChamps(Produit source, Produit cible) {
        cible.setTitre(source.getTitre());
        cible.setDescription(source.getDescription());
        cible.setCategorie(source.getCategorie());
        cible.setSousCategorie(source.getSousCategorie());
        cible.setDestination(source.getDestination());
        cible.setAdresse(source.getAdresse());
        cible.setPointRendezVous(source.getPointRendezVous());
        cible.setLatitude(source.getLatitude());
        cible.setLongitude(source.getLongitude());
        cible.setLieuDepart(source.getLieuDepart());
        cible.setLieuArrivee(source.getLieuArrivee());
        cible.setDureeMinutes(source.getDureeMinutes());
        cible.setDureeJours(source.getDureeJours());
        cible.setDatePrevue(source.getDatePrevue());
        cible.setDistanceKm(source.getDistanceKm());
        cible.setTransport(source.getTransport());
        cible.setNiveauDifficulte(source.getNiveauDifficulte());
        cible.setPrixAdulte(source.getPrixAdulte());
        cible.setPrixEnfant(source.getPrixEnfant());
        cible.setCapaciteMin(source.getCapaciteMin());
        cible.setCapaciteMax(source.getCapaciteMax());
        cible.setAgeMinimum(source.getAgeMinimum());
        cible.setLangues(source.getLangues());
        cible.setAccessiblePMR(source.getAccessiblePMR());
        cible.setInclus(source.getInclus());
        cible.setNonInclus(source.getNonInclus());
        cible.setConditions(source.getConditions());
        cible.setEquipement(source.getEquipement());
        cible.setImagePrincipale(source.getImagePrincipale());
        cible.setVideoUrl(source.getVideoUrl());
        cible.setAfficherItineraire(source.getAfficherItineraire());
        cible.setTypeDepart(source.getTypeDepart());
        cible.setHeureDepart(source.getHeureDepart());
        cible.setMinutesAvance(source.getMinutesAvance());
        cible.setDescriptionDepart(source.getDescriptionDepart());
        cible.setPhotoDepart(source.getPhotoDepart());
        cible.setModePriseEnCharge(source.getModePriseEnCharge());
        cible.setConfirmationDepart(source.getConfirmationDepart());
        cible.setTitresJours(source.getTitresJours().stream().map(t -> t == null ? "" : t).toList());
        cible.setArrets(source.getArrets().stream()
                .map(a -> new ArretDepart(a.getNom().trim(), a.getHeure(), a.getLatitude(), a.getLongitude())).toList());
        cible.setZone(source.getZone().stream()
                .map(z -> new PointZone(z.getLatitude(), z.getLongitude(), z.getNumero(), z.getExclusion())).toList());
    }

    public List<Produit> rechercherParDestination(String destination) {
        ValidationMetier.texte(destination, "Destination");
        return repository.findByStatutAndDestinationContainingIgnoreCase(
                StatutPublication.PUBLIEE, destination.trim());
    }

    public List<Produit> filtrerParCategorie(CategorieProduit categorie) {
        ValidationMetier.exiger(categorie != null, "Categorie obligatoire.");
        return repository.findByStatutAndCategorie(StatutPublication.PUBLIEE, categorie);
    }
}

