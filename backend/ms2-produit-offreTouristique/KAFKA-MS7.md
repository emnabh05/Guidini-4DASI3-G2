# Contrat Kafka MS2 → MS7 (notifications)

MS2 est **producteur** uniquement. MS7 consomme, crée les notifications (PostgreSQL, non lu), les pousse en SSE.

- **Broker** : celui de Guidini, `localhost:9092` (variable `KAFKA_BOOTSTRAP_SERVERS`).
- **Topic** : `ms2.product.events` (propriété `app.kafka.topics.product-events`).
- **Clé du message** : `PRODUCT:<id>` ou `OFFER:<id>` (ordre conservé par ressource).
- **Valeur** : JSON UTF-8, sans en-tête de type. Un message = un événement.
- **Livraison** : Transactional Outbox (comme MS4). L'événement est écrit dans la table `product_event_outbox` de MS2 dans la même
  transaction que le changement de statut, puis envoyé toutes les 5 s et supprimé après confirmation de Kafka. Si Kafka est
  indisponible, les événements attendent et partent dans l'ordre au retour du broker : aucun n'est perdu.
- **Doublons** : livraison « au moins une fois » ; dédupliquer sur `eventId` (UUID unique par événement).

## Champs (schemaVersion 1)

| Champ | Type | Remarque |
|---|---|---|
| eventId | string (UUID) | identifiant unique |
| eventType | string | un des 6 types ci-dessous |
| schemaVersion | number | `1` |
| source | string | `MS2` |
| resourceType | string | `PRODUCT` ou `OFFER` |
| resourceId | number | idProduit / idOffre |
| resourceTitle | string | titre |
| category | string \| null | `ACTIVITE` ou `CIRCUIT` (null pour une offre) |
| senderId | number | id MS1 de l'auteur de l'action |
| recipientId | number \| null | id MS1 du destinataire ; **null si destinataire = rôle** |
| recipientRole | string | `ADMIN` ou `PRESTATAIRE` |
| status | string | statut MS2 : `EN_ATTENTE`, `PUBLIEE`, `REFUSEE` |
| refusalReason | string \| null | motif, seulement pour les refus |
| timestamp | string | ISO 8601 UTC |

## Événements, destinataires et textes

| eventType | Quand | Destinataire | Titre | Message |
|---|---|---|---|---|
| PRODUCT_SUBMITTED | soumission d'une activité ou d'un circuit (→ EN_ATTENTE) | **tous les ADMIN** (`recipientId` null, `recipientRole` ADMIN) | Nouvelle demande de validation | Le prestataire a soumis le produit touristique « {resourceTitle} » pour validation. |
| PRODUCT_PUBLISHED | acceptation par un admin (→ PUBLIEE) | prestataire `recipientId` | Produit publié avec succès | Votre produit touristique « {resourceTitle} » a été validé et publié. |
| PRODUCT_REFUSED | refus par un admin (→ REFUSEE) | prestataire `recipientId` | Produit refusé | Votre produit touristique « {resourceTitle} » a été refusé par l'administrateur. + motif `refusalReason` |
| OFFER_SUBMITTED | soumission d'une offre | **tous les ADMIN** | Nouvelle offre en attente de validation | Le prestataire a soumis l'offre touristique « {resourceTitle} » pour validation. |
| OFFER_PUBLISHED | acceptation d'une offre | prestataire `recipientId` | Offre publiée avec succès | Votre offre touristique « {resourceTitle} » a été validée et publiée. |
| OFFER_REFUSED | refus d'une offre | prestataire `recipientId` | Offre touristique refusée | Votre offre touristique « {resourceTitle} » a été refusée par l'administrateur. + motif |

Pas d'événement pour : brouillon, duplication, archivage, consultation, étapes de circuit, opération refusée ou invalide,
publication directe d'un administrateur sur sa propre création.

## Exemples

```json
{"eventId":"550e8400-e29b-41d4-a716-446655440000","eventType":"PRODUCT_SUBMITTED","schemaVersion":1,"source":"MS2",
 "resourceType":"PRODUCT","resourceId":12,"resourceTitle":"Découverte de Sidi Bou Saïd","category":"ACTIVITE",
 "senderId":5,"recipientId":null,"recipientRole":"ADMIN","status":"EN_ATTENTE","refusalReason":null,
 "timestamp":"2026-12-09T14:30:00Z"}
```
```json
{"eventId":"550e8400-e29b-41d4-a716-446655440002","eventType":"PRODUCT_REFUSED","schemaVersion":1,"source":"MS2",
 "resourceType":"PRODUCT","resourceId":12,"resourceTitle":"Découverte de Sidi Bou Saïd","category":"ACTIVITE",
 "senderId":1,"recipientId":5,"recipientRole":"PRESTATAIRE","status":"REFUSEE","refusalReason":"Photos manquantes",
 "timestamp":"2026-12-09T14:35:00Z"}
```

## Adaptations faites dans MS7 (`src/consumer.js`, `administrateurs.js`, `notifications.js`, `schema.sql`)

1. Le consommateur s'abonne aussi à `ms2.product.events` (variable `KAFKA_MS2_TOPIC`).
2. Les messages `source: "MS2"` sont validés à part ; ceux de MS4 sont traités comme avant.
3. Les 6 titres et messages sont ajoutés, le motif du refus est ajouté au message.
4. `recipientId` null et rôle `ADMIN` : une notification par administrateur, identifiant `eventId:idAdmin`. Les administrateurs
   viennent de **`MS7_ADMIN_IDS`** (ex. `2`) : MS1 ne liste les utilisateurs qu'à un administrateur, et MS7 ne se fait pas passer
   pour l'un d'eux. Sans cette variable, les soumissions ne notifient personne (un avertissement est journalisé).
5. La table `notifications_invitation` accepte `mission_id` nul et gagne `resource_type` / `resource_id`
   (migration automatique au démarrage). Les notifications exposées contiennent `resourceType` et `resourceId`.
