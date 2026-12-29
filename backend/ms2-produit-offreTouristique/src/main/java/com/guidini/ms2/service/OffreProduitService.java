package com.guidini.ms2.service;

import com.guidini.ms2.messaging.ProductEvent;
import com.guidini.ms2.messaging.ProductEventType;
import org.springframework.context.ApplicationEventPublisher;
import com.guidini.ms2.domain.*;
import com.guidini.ms2.exception.RessourceIntrouvableException;
import com.guidini.ms2.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.util.List;
import java.util.Objects;

/**
 * Operations metier. Les identifiants des acteurs doivent provenir du contexte
 * authentifie ; les autorisations administrateur seront raccordees avec JWT.
 */
@Service
@Transactional(readOnly = true)
public class OffreProduitService {
    private final OffreProduitRepository repository;
    private final ProduitRepository produitRepository;
    private final ApplicationEventPublisher evenements;

    public OffreProduitService(OffreProduitRepository repository, ProduitRepository produitRepository,
            ApplicationEventPublisher evenements) {
        this.repository = repository;
        this.produitRepository = produitRepository;
        this.evenements = evenements;
    }

    public OffreProduit consulterOffre(Long id) {
        return repository.findById(id).orElseThrow(
                () -> new RessourceIntrouvableException("Offre introuvable : " + id));
    }

    public List<OffreProduit> consulterPublications() {
        return repository.findAll(CataloguePublicService.offresVisibles());
    }

    public OffreProduit consulterPublication(Long id) {
        return repository.findOne(CataloguePublicService.offresVisibles().and((r, q, cb) -> cb.equal(r.get("idOffre"), id))).orElseThrow(
                () -> new RessourceIntrouvableException("Publication introuvable : " + id));
    }

    public List<OffreProduit> consulterParProprietaire(Long proprietaireId) {
        return repository.findByProprietaireId(proprietaireId);
    }

    public List<OffreProduit> consulterTout() {
        return repository.findAll();
    }

    public List<OffreProduit> consulterDemandesPublication() {
        return repository.findByStatut(StatutPublication.EN_ATTENTE);
    }

    @Transactional
    public OffreProduit creerOffre(OffreProduit donnees, Long auteurId) {
        ValidationMetier.identifiant(auteurId);
        ValidationMetier.offre(donnees, false);
        OffreProduit cible = new OffreProduit();
        copierChamps(donnees, cible);
        cible.setCreatedBy(auteurId);
        cible.setProprietaireId(auteurId);
        for (Produit p : donnees.getProduits()) {
            ValidationMetier.exiger(p.getIdProduit() != null, "Identifiant produit obligatoire.");
            cible.ajouterProduit(chargerProduit(p.getIdProduit()));
        }
        return repository.save(cible);
    }

    @Transactional
    public OffreProduit modifierOffre(Long id, OffreProduit donnees) {
        return modifierOffre(id, donnees, false);
    }

    /**
     * L'administrateur peut aussi corriger une offre publiee : elle reste publiee et doit rester complete.
     * Ses produits sont alors remplaces par ceux recus, dans la meme transaction.
     */
    @Transactional
    public OffreProduit modifierOffre(Long id, OffreProduit donnees, boolean administrateur) {
        OffreProduit cible = consulterOffre(id);
        boolean publiee = administrateur && cible.getStatut() == StatutPublication.PUBLIEE;
        if (!publiee) ValidationMetier.modifiable(cible.getStatut());
        ValidationMetier.offre(donnees, false);
        copierChamps(donnees, cible);
        if (publiee) remplacerProduits(cible, donnees);
        ValidationMetier.offre(cible, publiee);
        if (!publiee) remettreEnBrouillon(cible);
        return repository.save(cible);
    }

    private void remplacerProduits(OffreProduit cible, OffreProduit donnees) {
        List<Long> voulus = donnees.getProduits().stream().map(Produit::getIdProduit).distinct().toList();
        ValidationMetier.exiger(voulus.stream().allMatch(Objects::nonNull), "Identifiant produit obligatoire.");
        List<Long> actuels = cible.getProduits().stream().map(Produit::getIdProduit).toList();
        List.copyOf(cible.getProduits()).stream().filter(p -> !voulus.contains(p.getIdProduit())).forEach(cible::retirerProduit);
        voulus.stream().filter(p -> !actuels.contains(p)).forEach(p -> cible.ajouterProduit(chargerProduit(p)));
    }

    @Transactional
    public OffreProduit dupliquerOffre(Long id, Long auteurId) {
        return creerOffre(consulterOffre(id), auteurId);
    }

    @Transactional
    public OffreProduit archiverOffre(Long id) {
        OffreProduit cible = consulterOffre(id);
        cible.setStatut(StatutPublication.ARCHIVEE);
        return repository.save(cible);
    }

    /** Suppression definitive : les produits inclus sont conserves, seul le lien disparait. */
    @Transactional
    public void supprimerOffre(Long id) {
        OffreProduit cible = consulterOffre(id);
        ValidationMetier.supprimable(cible.getStatut());
        repository.delete(cible);
    }

    @Transactional
    public OffreProduit soumettreValidation(Long id) {
        OffreProduit cible = consulterOffre(id);
        ValidationMetier.modifiable(cible.getStatut());
        ValidationMetier.offre(cible, true);
        cible.setStatut(StatutPublication.EN_ATTENTE);
        cible.setValidatedBy(null);
        cible.setMotifRefus(null);
        OffreProduit enregistree = repository.save(cible);
        evenements.publishEvent(ProductEvent.soumission(ProductEventType.OFFER_SUBMITTED,
                ProductEvent.RESOURCE_OFFER, enregistree.getIdOffre(), enregistree.getTitre(), null,
                enregistree.getProprietaireId(), enregistree.getStatut()));
        return enregistree;
    }

    @Transactional
    public OffreProduit accepterPublication(Long id, Long administrateurId) {
        ValidationMetier.identifiant(administrateurId);
        OffreProduit cible = consulterOffre(id);
        ValidationMetier.enAttente(cible.getStatut());
        ValidationMetier.offre(cible, true);
        OffreProduit publiee = publier(cible, administrateurId);
        evenements.publishEvent(ProductEvent.decision(ProductEventType.OFFER_PUBLISHED,
                ProductEvent.RESOURCE_OFFER, publiee.getIdOffre(), publiee.getTitre(), null,
                administrateurId, publiee.getProprietaireId(), publiee.getStatut(), null));
        return publiee;
    }

    @Transactional
    public OffreProduit refuserPublication(Long id, Long administrateurId, String motif) {
        ValidationMetier.identifiant(administrateurId);
        ValidationMetier.texte(motif, "Motif du refus");
        OffreProduit cible = consulterOffre(id);
        ValidationMetier.enAttente(cible.getStatut());
        cible.setStatut(StatutPublication.REFUSEE);
        cible.setValidatedBy(administrateurId);
        cible.setMotifRefus(motif.trim());
        OffreProduit refusee = repository.save(cible);
        evenements.publishEvent(ProductEvent.decision(ProductEventType.OFFER_REFUSED,
                ProductEvent.RESOURCE_OFFER, refusee.getIdOffre(), refusee.getTitre(), null,
                administrateurId, refusee.getProprietaireId(), refusee.getStatut(), refusee.getMotifRefus()));
        return refusee;
    }

    @Transactional
    public OffreProduit publierDirectement(Long id, Long administrateurId) {
        ValidationMetier.identifiant(administrateurId);
        OffreProduit cible = consulterOffre(id);
        boolean archivee = cible.getStatut() == StatutPublication.ARCHIVEE;
        if (!archivee) ValidationMetier.modifiable(cible.getStatut());
        boolean propreCreation = Objects.equals(cible.getCreatedBy(), administrateurId)
                && Objects.equals(cible.getProprietaireId(), administrateurId);
        // Une offre archivee deja validee peut etre remise en ligne, meme si elle vient d'un prestataire.
        ValidationMetier.exiger(propreCreation || (archivee && cible.getValidatedBy() != null),
                "La publication directe est reservee aux propres creations de l'administrateur.");
        ValidationMetier.offre(cible, true);
        return publier(cible, administrateurId);
    }

    private OffreProduit publier(OffreProduit cible, Long administrateurId) {
        cible.setStatut(StatutPublication.PUBLIEE);
        cible.setValidatedBy(administrateurId);
        cible.setMotifRefus(null);
        return repository.save(cible);
    }

    private void remettreEnBrouillon(OffreProduit cible) {
        cible.setStatut(StatutPublication.BROUILLON);
        cible.setValidatedBy(null);
        cible.setMotifRefus(null);
    }

    // Seuls les champs editables sont copies : ni identite, ni audit, ni statut.
    private void copierChamps(OffreProduit source, OffreProduit cible) {
        cible.setTitre(source.getTitre());
        cible.setDescription(source.getDescription());
        cible.setPrixGlobal(source.getPrixGlobal());
        cible.setDateDebut(source.getDateDebut());
        cible.setDateFin(source.getDateFin());
        cible.setInclus(source.getInclus());
        cible.setNonInclus(source.getNonInclus());
        cible.setConditions(source.getConditions());
    }

    @Transactional
    public OffreProduit ajouterProduit(Long idOffre, Long idProduit) {
        OffreProduit offre = consulterOffre(idOffre);
        ValidationMetier.modifiable(offre.getStatut());
        offre.ajouterProduit(chargerProduit(idProduit));
        remettreEnBrouillon(offre);
        return repository.save(offre);
    }

    @Transactional
    public OffreProduit retirerProduit(Long idOffre, Long idProduit) {
        OffreProduit offre = consulterOffre(idOffre);
        ValidationMetier.modifiable(offre.getStatut());
        Produit produit = offre.getProduits().stream()
                .filter(p -> Objects.equals(p.getIdProduit(), idProduit)).findFirst()
                .orElseThrow(() -> new RessourceIntrouvableException("Produit absent de l'offre."));
        offre.retirerProduit(produit);
        remettreEnBrouillon(offre);
        return repository.save(offre);
    }

    private Produit chargerProduit(Long id) {
        Produit produit = produitRepository.findById(id).orElseThrow(
                () -> new RessourceIntrouvableException("Produit introuvable : " + id));
        ValidationMetier.exiger(produit.getStatut() != StatutPublication.ARCHIVEE,
                "Un produit archive ne peut pas etre ajoute a une offre.");
        return produit;
    }
}

