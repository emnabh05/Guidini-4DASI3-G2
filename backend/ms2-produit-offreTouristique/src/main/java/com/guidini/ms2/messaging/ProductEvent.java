package com.guidini.ms2.messaging;

import com.guidini.ms2.domain.CategorieProduit;
import com.guidini.ms2.domain.StatutPublication;
import java.time.Instant;
import java.util.UUID;

/**
 * Contrat JSON publie sur le topic ms2.product.events et consomme par MS7.
 * Aucune entite JPA, aucun secret : uniquement ce qu'il faut pour construire une notification.
 * recipientId est null quand le destinataire est un role (administrateurs) : MS7 le resout.
 */
public record ProductEvent(
        String eventId,
        ProductEventType eventType,
        int schemaVersion,
        String source,
        String resourceType,
        Long resourceId,
        String resourceTitle,
        CategorieProduit category,
        Long senderId,
        Long recipientId,
        String recipientRole,
        StatutPublication status,
        String refusalReason,
        String timestamp) {

    public static final int SCHEMA_VERSION = 1;
    public static final String SOURCE = "MS2";
    public static final String RESOURCE_PRODUCT = "PRODUCT";
    public static final String RESOURCE_OFFER = "OFFER";

    public String cleKafka() {
        return resourceType + ":" + resourceId;
    }

    /** Soumission : destinataires = les administrateurs (par role, resolus cote MS7). */
    public static ProductEvent soumission(ProductEventType type, String resourceType, Long id, String titre,
            CategorieProduit categorie, Long proprietaireId, StatutPublication statut) {
        return creer(type, resourceType, id, titre, categorie, proprietaireId, null, "ADMIN", statut, null);
    }

    /** Publication ou refus : destinataire = le prestataire proprietaire. */
    public static ProductEvent decision(ProductEventType type, String resourceType, Long id, String titre,
            CategorieProduit categorie, Long administrateurId, Long proprietaireId, StatutPublication statut,
            String motif) {
        return creer(type, resourceType, id, titre, categorie, administrateurId, proprietaireId,
                "PRESTATAIRE", statut, motif);
    }

    private static ProductEvent creer(ProductEventType type, String resourceType, Long id, String titre,
            CategorieProduit categorie, Long senderId, Long recipientId, String recipientRole,
            StatutPublication statut, String motif) {
        return new ProductEvent(UUID.randomUUID().toString(), type, SCHEMA_VERSION, SOURCE, resourceType, id,
                titre, categorie, senderId, recipientId, recipientRole, statut, motif,
                Instant.now().toString());
    }
}
