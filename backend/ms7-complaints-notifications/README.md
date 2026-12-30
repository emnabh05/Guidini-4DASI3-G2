
# MS7 — Notifications d’invitation

MS7 utilise Node.js, Express et KafkaJS. Il consomme `ms4.mission.events`
avec le groupe Kafka `ms7-notifications` et s’enregistre dans Eureka sur le port `8087`.
La table PostgreSQL existante est migrée au démarrage. La clé unique devient
`eventId`, ce qui permet plusieurs notifications pour une même invitation et
préserve leur statut de lecture lors d’une relivraison Kafka.

## Lancement local

Créer la base PostgreSQL `guidini_ms7` et démarrer Kafka, Eureka et MS4.
Kafka doit connaître les topics publiés par MS4 avant le démarrage du consommateur.
Copier `.env.example` vers `.env` et configurer PostgreSQL,
`JWT_SECRET` avec la même valeur que dans MS1, et `KAFKA_BROKERS` au besoin.
Si la Gateway tourne sur une autre machine ou dans un conteneur, définir
`MS7_ADVERTISED_HOST` sur une adresse de MS7 accessible depuis la Gateway.

Depuis ce dossier, avec Node.js 22 ou ultérieur :

```powershell
npm ci
npm start
```

Redémarrer la Gateway pour charger la route MS7. Si elle écoute sur `18080`,
définir `$env:GUIDINI_GATEWAY_URL = 'http://localhost:18080'` avant de lancer
le serveur Angular. Par défaut, Angular relaie ces requêtes vers le port `8080`.

## Utilisation

Se connecter avec un compte guide ou chauffeur MS1, puis ouvrir **Mes invitations**.
Tester l’émission en créant une invitation dans l’API MS4 avec l’identifiant du compte
destinataire. La cloche et la liste se mettent à jour via SSE après persistance.

Les routes exigent un JWT émis par MS1. Le destinataire est dérivé du jeton.

- `GET /api/notifications?page=0` liste les notifications les plus récentes, 50 par page.
- `GET /api/notifications/unread-count` renvoie le nombre total de notifications non lues.
- `GET /api/notifications/stream` reçoit les événements en temps réel.
- `PATCH /api/notifications/{id}/read` marque une notification comme lue.
- `PATCH /api/notifications/read-all` marque toutes les notifications de l’utilisateur comme lues.
- `PATCH /api/notifications/{invitationId}/lecture` reste disponible pour les invitations.

Le consommateur lit aussi `ms4.invitation.creee` pour les invitations déjà en
attente. Vider `KAFKA_LEGACY_TOPIC` permet de retirer cette compatibilité une fois
la migration terminée. Le registre de connexions SSE est en mémoire et prévu pour
une instance MS7. Plusieurs onglets du même utilisateur peuvent se connecter à cette instance.

## Documentation Swagger

`GET /v3/api-docs` renvoie la documentation OpenAPI, écrite dans `src/openapi.js`. Elle s’affiche dans le portail de la
Gateway : `http://localhost:8080/swagger-ui.html`, choix **ms7-complaints-notifications**. Toute route ajoutée ou retirée
doit y être reportée, sinon `test/openapi.test.js` échoue.

## Événements de MS2 (produits et offres touristiques)

MS7 consomme aussi `ms2.product.events` (`KAFKA_MS2_TOPIC`) : soumission, publication et refus des produits et des offres
(`PRODUCT_*`, `OFFER_*`). Le prestataire concerné reçoit les publications et refus ; les soumissions vont à chaque
administrateur listé dans `MS7_ADMIN_IDS` (ids MS1, séparés par des virgules). Contrat complet :
`backend/ms2-produit-offreTouristique/KAFKA-MS7.md`.

## Événements de MS3 (réservations et paiements)

MS7 consomme également `reservation.confirmee` (`KAFKA_MS3_TOPIC`). MS3 publie cet événement après la validation du
paiement, via son outbox MySQL (délai normal : environ 5 secondes). À la réception, MS7 enregistre deux notifications
pour `idClient` : réservation confirmée et paiement confirmé. Les identifiants sont déterministes par réservation,
donc une nouvelle livraison Kafka ne crée pas de doublons.

```json
{"idReservation":3,"idClient":1,"nombrePlaces":1,"montantTotal":70.00,"dateConfirmation":"2026-12-10T10:20:06"}
```

## Événements de MS6 (publications et commentaires)

MS7 consomme aussi `ms6.commentaire.events` (`KAFKA_MS6_TOPIC`), publié par la Transactional Outbox de MS6 lorsqu'un
utilisateur commente la publication d'un autre auteur (`COMMENT_ADDED`). À la réception, MS7 enregistre la notification
(`Nouveau commentaire`, `resourceType: "POST"`, `resourceId: postId`, déduplication sur `eventId`) pour l'auteur de la
publication (`recipientId`) et la diffuse en temps réel via SSE vers la cloche du frontend.

> **Important :** le topic `ms6.commentaire.events` doit exister dans Kafka **avant** le démarrage de MS7 (KafkaJS échoue
> au démarrage sinon). Lancer MS6 avant MS7 ou créer le topic manuellement :
> ```powershell
> kafka-topics.bat --bootstrap-server localhost:9092 --create --if-not-exists --topic ms6.commentaire.events --partitions 3 --replication-factor 1
> ```
Contrat complet : `backend/ms6-posts/KAFKA-MS7.md`.

### Vérification locale sans frontend ni Docker

Prérequis : Kafka accessible sur `localhost:9092`, PostgreSQL MS7 sur `localhost:5432`, MySQL MS3 sur `localhost:3306`,
Eureka sur `localhost:8761`, ainsi que les dépendances des services installées. Dans `.env` de MS7, garder
`KAFKA_BROKERS=localhost:9092` et `KAFKA_MS3_TOPIC=reservation.confirmee`, puis renseigner PostgreSQL et le même
`JWT_SECRET` que MS1 (au moins 32 octets).

1. Démarrer Kafka, PostgreSQL, MySQL et Eureka localement.
2. Dans IntelliJ, lancer `ApiGatewayApplication` seulement si nécessaire; pour ce test direct, il n'est pas requis.
   Lancer ensuite `Ms2Application` et `Ms3ReservationsPaymentsApplication`. Dans la configuration Run de MS3, ajouter
   `KAFKA_BOOTSTRAP_SERVERS=localhost:9092` si cette valeur n'est pas déjà celle par défaut.
3. Dans le terminal IntelliJ, ouvrir `backend/ms7-complaints-notifications` et lancer `npm.cmd start` (après avoir
   installé les dépendances avec `npm.cmd ci` si nécessaire). MS7 doit démarrer sans erreur PostgreSQL ou Kafka et
   afficher `MS7 écoute sur le port 8087`.
4. Ouvrir `http://localhost:8083/swagger-ui.html`. Avec un vrai `idClient` MS1 et un vrai identifiant d'activité publié
   par MS2, appeler `POST /api/reservations` avec :

   ```json
   {"idClient":1,"typeReservation":"ACTIVITE","idActivite":1,"idOffre":null,"nombrePlaces":1,"participants":["Test Kafka"]}
   ```

5. Reprendre `idReservation` dans la réponse, puis appeler `POST /api/paiements` :

   ```json
   {"idReservation":3,"mode":"CARTE_BANCAIRE"}
   ```

6. Dans la console MS3, vérifier `Événement Kafka 3 publié sur reservation.confirmee`. Dans la console MS7, vérifier
   `Événement MS3 traité : réservation 3, notifications envoyées au client 1.` Une livraison peut prendre quelques
   secondes. Pour confirmer les lignes persistées, consulter PostgreSQL :

   ```sql
   SELECT event_id, type, professionnel_id, resource_type, resource_id
   FROM notifications_invitation
   WHERE event_id IN ('ms3:3:reservation', 'ms3:3:paiement');
   ```

Remplacer les identifiants d'exemple par ceux réellement retournés par MS1/MS2/MS3. Le test n'est possible que si un
broker Kafka local écoute déjà sur `localhost:9092`; IntelliJ lance MS3/MS7 mais ne fournit pas lui-même le broker.

## Réclamations

Routes sous `/api/reclamations` (Gateway : `http://localhost:8080/api/reclamations`). Toutes exigent le JWT de MS1 :
l'identité (`id`) et le rôle (`role`) sont lus dans le jeton, jamais dans le corps de la requête.

| Méthode | Route | Rôle | Rôle métier |
|---|---|---|---|
| `POST` | `/api/reclamations` | TOURISTE, PRESTATAIRE | Créer une réclamation : `{ "sujet", "description", "categorie" }` |
| `GET` | `/api/reclamations/mes-reclamations?page=0` | connecté | Consulter ses propres réclamations |
| `GET` | `/api/reclamations/{id}` | auteur ou ADMIN | Suivre le statut, avec l'historique des changements |
| `GET` | `/api/reclamations?statut=OUVERTE&page=0` | ADMIN | Consulter toutes les réclamations (filtre facultatif) |
| `PATCH` | `/api/reclamations/{id}/traiter` | ADMIN | Prendre en charge : `OUVERTE → EN_COURS` |
| `PATCH` | `/api/reclamations/{id}/repondre` | ADMIN | Répondre (`{ "reponse" }` obligatoire), statut `EN_COURS` |
| `PATCH` | `/api/reclamations/{id}/resoudre` | ADMIN | Résoudre (`{ "reponse" }` facultatif) : `→ RESOLUE` |
| `PATCH` | `/api/reclamations/{id}/rejeter` | ADMIN | Rejeter (`{ "reponse" }` = motif, obligatoire) : `→ REJETEE` |

- Catégories : `RESERVATION`, `PAIEMENT`, `PRODUIT`, `OFFRE`, `MISSION`, `COMPTE`, `AUTRE` (défaut).
- Statuts : `OUVERTE → EN_COURS → RESOLUE | REJETEE`. Une réclamation résolue ou rejetée est close : toute action
  renvoie `409`. Une réclamation d'un autre utilisateur renvoie `404` (on ne révèle pas son existence).
- Codes : `201` création, `400` données invalides, `401` sans jeton valide, `403` rôle insuffisant.
- Notifications : la création notifie chaque administrateur de `MS7_ADMIN_IDS` (`COMPLAINT_CREATED`) ; chaque
  changement de statut notifie l'auteur (`COMPLAINT_EN_COURS`, `COMPLAINT_RESOLUE`, `COMPLAINT_REJETEE`), en base et en
  temps réel (SSE). Elles apparaissent dans la cloche du front.
- Tables PostgreSQL créées au démarrage : `reclamations` et `reclamations_historique`.

## Conflits

Un conflit concerne deux comptes MS1 et peut référencer une réservation, un produit, une offre ou une mission.
Les appels passent par `http://localhost:8080/api/conflits` avec `Authorization: Bearer <token_obtenu_depuis_MS1>`.
Le JWT fournit l'identifiant et le rôle de l'appelant. MS7 vérifie le défendeur auprès de MS1 via
`GET /api/utilisateurs/{id}`, avec `MS1_URL` (par défaut `http://localhost:8081`) et un délai de trois secondes.

| Méthode | Route | Acteur et données |
|---|---|---|
| POST | `/api/conflits` | Compte non administrateur. Corps avec `defendeurId`, `type`, `objet`, `description` et éventuellement le couple `referenceType`, `referenceId`. |
| GET | `/api/conflits/mes-conflits?role=plaignant&page=0` | Compte connecté. Le filtre facultatif accepte `plaignant` ou `defendeur`. |
| GET | `/api/conflits/{id}` | Partie ou administrateur. Inclut les messages et l'historique. |
| POST | `/api/conflits/{id}/messages` | Partie ou administrateur. Corps `{"contenu":"…"}`. |
| PATCH | `/api/conflits/{id}/retirer` | Plaignant. Aucun corps. |
| GET | `/api/conflits?statut=OUVERT&type=PRESTATION&page=0` | Administrateur. Filtres facultatifs. |
| PATCH | `/api/conflits/{id}` | Administrateur. Corps avec `statut`, `decisionAdmin` ou les deux selon l'action. |

- Types acceptés : `RESERVATION`, `PAIEMENT`, `PRESTATION`, `ANNULATION`, `COMPORTEMENT`, `AUTRE`.
  Les références acceptent `RESERVATION`, `PRODUIT`, `OFFRE` ou `MISSION`. Les listes renvoient 20 lignes par page, les plus récentes en premier.
- Le conflit démarre en `OUVERT`. L’administrateur le passe en `EN_MEDIATION`, peut modifier sa décision
  pendant la médiation, puis soumet une décision avec `RESOLU` ou `REJETE`. Le plaignant peut passer un conflit actif à `RETIRE`.
- Les trois statuts finaux bloquent les actions. PostgreSQL empêche les doublons actifs pour le même couple de parties
  et la même référence, y compris quand la référence est absente. Les transitions et les messages sont protégés par
  un verrou sur le conflit. Chaque changement de statut est enregistré dans la même transaction que la mise à jour.
- Codes : `201` création, `200` lecture ou mise à jour, `400` données invalides ou défendeur inconnu,
  `401` jeton invalide, `403` action interdite, `404` conflit absent ou inaccessible, `409` doublon ou transition interdite,
  `503` MS1 indisponible.
- Les notifications `CONFLICT_*` utilisent `resourceType: "CONFLIT"`. La création alerte le défendeur et les
  administrateurs configurés dans `MS7_ADMIN_IDS`. Les messages et les transitions alertent les parties concernées.
  Les notifications sont enregistrées et diffusées après la transaction de conflit.

## Messagerie et appels (API externe Stream)

Les messages, les photos, les messages vocaux et les appels passent par [Stream](https://getstream.io). MS7 n'en stocke aucun :
il contrôle qui peut écrire à qui, puis signe un jeton Stream d'une heure pour l'utilisateur connecté.

Dans le fichier `.env` à la racine (jamais dans Git) : `STREAM_API_KEY` et `STREAM_API_SECRET`. Sans ces clés, les routes répondent 503
et le reste de MS7 fonctionne normalement. Le secret ne doit jamais être mis dans Angular.

| Route (tous les rôles) | Rôle |
| --- | --- |
| `POST /api/messagerie/session` | clé publique et jeton Stream de l'utilisateur |
| `GET /api/messagerie/contacts` | comptes à qui il peut écrire |
| `POST /api/messagerie/conversations` `{ "destinataireId": 2 }` | ouvre la conversation, ou retrouve celle qui existe |
| `POST /api/messagerie/conversations/{id}/appels` | prépare un appel entre les deux membres ; vidéo avec `{ "video": true }` |

- L'administration écrit à tout le monde et tout le monde peut lui écrire.
- Un touriste peut écrire à une agence, un guide ou un chauffeur. Une agence peut écrire à un guide ou un chauffeur.
- Un touriste n'est jamais démarché : les autres peuvent seulement répondre s'il a écrit le premier.
- Deux comptes du même rôle ne peuvent pas s'écrire (sauf administration).
- À la première connexion après un démarrage, MS7 retire les droits par défaut de l'application Stream (créer un canal ou un appel,
  chercher des comptes, changer son nom). L'application Stream doit donc être réservée à Guidini.
