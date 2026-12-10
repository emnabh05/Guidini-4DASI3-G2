package com.guidini.ms2.repository;

import com.guidini.ms2.domain.CategorieProduit;
import com.guidini.ms2.domain.Produit;
import com.guidini.ms2.domain.StatutPublication;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ProduitRepository extends JpaRepository<Produit, Long>, JpaSpecificationExecutor<Produit> {

    List<Produit> findByStatut(StatutPublication statut);

    Optional<Produit> findByIdProduitAndStatut(Long idProduit, StatutPublication statut);

    List<Produit> findByProprietaireId(Long proprietaireId);

    List<Produit> findByStatutAndCategorie(StatutPublication statut, CategorieProduit categorie);

    List<Produit> findByStatutAndDestinationContainingIgnoreCase(
            StatutPublication statut, String destination);

    /** Nombre d'offres qui incluent ce produit (un produit inclus ne peut pas etre supprime). */
    @Query("select count(o) from OffreProduit o join o.produits p where p.idProduit = :idProduit")
    long compterOffresIncluant(@Param("idProduit") Long idProduit);
}
