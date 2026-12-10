# Contrat Kafka MS6 → MS7 (notifications de commentaires)

MS6 (`ms6-posts`) est **producteur** uniquement. MS7 (`ms7-complaints-notifications`) consomme, enregistre la notification (PostgreSQL, non lue) et la pousse en temps réel (SSE) vers la cloche du frontend.

- **Broker** : celui de Guidini, `localhost:9092` (variable `KAFKA_BOOTSTRAP_SERVERS`).
- **Topic** : `ms6.commentaire.events` (propriété `ms6.kafka.topic.commentaires` côté MS6, variable `KAFKA_MS6_TOPIC` côté MS7), 3 partitions, facteur de réplication 1.
- **Clé du message** : `idPost` en chaîne de caractères (ex. `"12"`). Garantit la conservation de l'ordre des commentaires d'une même publication.
- **Valeur** : JSON UTF-8 sans en-tête de type (`spring.kafka.producer.properties.spring.json.add.type.headers=false`). Un message = un événement.
- **Livraison (Transactional Outbox)** :
  - Dans la même transaction JPA que l'enregistrement du commentaire, `CommentaireEventOutbox` insère l'événement dans la table `commentaire_event_outbox` (`@Transactional(propagation = MANDATORY)`).
  - Si la transaction métier échoue ou est annulée, aucune ligne outbox n'est écrite (aucun événement fantôme).
  - Une tâche planifiée (`CommentaireEventProducer`, toutes les 5 s via `ms6.kafka.publication.interval-ms`) lit les 50 lignes les plus anciennes, envoie chacune à Kafka de façon synchrone (`get(5, SECONDS)`), et ne supprime la ligne qu'après confirmation du broker.
  - En cas d'échec Kafka, l'envoi s'arrête immédiatement (sans trace complète dans les logs) et reprend au passage suivant, en conservant l'ordre.
- **Garantie & doublons** : livraison **au moins une fois** (`acks=all`, `enable.idempotence=true`). MS7 déduplique sur `eventId` (`INSERT ... ON CONFLICT (event_id) DO NOTHING`).
- **Règle métier** : aucun événement n'est émis lorsque l'auteur du commentaire est l'auteur de la publication.

## Champs (`schemaVersion` 1)

| Champ | Type | Remarque |
|---|---|---|
| `schemaVersion` | `number` | `1` |
| `source` | `string` | `"MS6"` |
| `eventId` | `string` | `"ms6:commentaire:<idCommentaire>"` (unique et déterministe) |
| `eventType` | `string` | `"COMMENT_ADDED"` |
| `postId` | `number` | identifiant de la publication commentée |
| `postTitle` | `string` | titre de la publication |
| `commentaireId` | `number` | identifiant du commentaire créé |
| `auteurCommentaireId` | `number` | identifiant MS1 de l'auteur du commentaire |
| `auteurCommentaireNom` | `string` | nom complet de l'auteur du commentaire (résolu via OpenFeign / MS1) |
| `recipientId` | `number` | identifiant MS1 de l'auteur de la publication (destinataire) |
| `timestamp` | `string` | date/heure ISO 8601 UTC (ex. `"2026-12-10T17:15:00Z"`) |

## Exemple JSON complet

```json
{
  "schemaVersion": 1,
  "source": "MS6",
  "eventId": "ms6:commentaire:42",
  "eventType": "COMMENT_ADDED",
  "postId": 12,
  "postTitle": "Découverte de Sidi Bou Saïd",
  "commentaireId": 42,
  "auteurCommentaireId": 5,
  "auteurCommentaireNom": "Sarra Trabelsi",
  "recipientId": 1,
  "timestamp": "2026-12-10T17:15:00Z"
}
```

## Traitement dans MS7 (`src/consumer.js`)

1. MS7 s'abonne à `ms6.commentaire.events` (`KAFKA_MS6_TOPIC`). Le topic doit exister avant le démarrage de MS7 (KafkaJS échoue sinon).
2. Quand `evenement.source === 'MS6'`, `traiterEvenementMs6` vérifie : `schemaVersion === 1`, `eventType === 'COMMENT_ADDED'`, `eventId` conforme à `/^[\w:-]{1,80}$/`, `postId` et `recipientId` entiers positifs, et `timestamp` ISO valide.
3. Enregistrement en PostgreSQL (`notifications_invitation`) :
   - `id = eventId`, `type = 'COMMENT_ADDED'`, `titre = 'Nouveau commentaire'`
   - `message = "<auteurCommentaireNom> a commenté votre publication « <postTitle> »."`
   - `destinataire = recipientId`, `creeLe = timestamp`, `resourceType = 'POST'`, `resourceId = postId`, `missionId = null`, `invitationId = null`
4. Si la ligne est nouvelle (non dupliquée), `flux.publier(recipientId, 'notification', notification)` diffuse l'alerte en SSE vers la cloche du frontend.

## Colonne `payload` (MySQL / MariaDB)

La colonne `payload` est déclarée `@Column(length = 65535)` (sans `@Lob`) : Hibernate crée un `text` sur MySQL/MariaDB.
Avec l'ancien `@Lob`, la colonne était un `tinytext` (255 caractères) et chaque commentaire échouait en 500
(`Data too long for column 'payload'`). `ddl-auto=update` ne modifie pas une colonne existante : si la table a déjà
été créée avant cette correction, exécuter une fois dans `guideme_ms6` :

```sql
ALTER TABLE commentaire_event_outbox MODIFY payload TEXT NOT NULL;
```
