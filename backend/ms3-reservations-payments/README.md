# MS3 — Réservations et paiements

## Concept

MS3 gère le parcours de réservation de Guidini, de la consultation des places jusqu’à la confirmation : un touriste choisit une activité ou une offre publiée dans le catalogue MS2, indique son groupe, puis choisit un mode de règlement. MS3 vérifie le prix et la capacité auprès de MS2, conserve la réservation et le paiement dans sa base, puis transmet les événements utiles à MS7 pour les notifications.

```mermaid
flowchart LR
    T[Touriste / Angular] -->|REST + JWT| G[API Gateway : 8080]
    G -->|Eureka / REST| R[MS3 : réservations et paiements]
    R -->|OpenFeign / REST synchrone| C[MS2 : catalogue]
    R --> D[(MySQL ms3_db)]
    R -->|Outbox puis Kafka| K[Topic reservation.confirmee]
    K --> N[MS7 : notifications]
    N --> P[(PostgreSQL MS7)]
    T <-->|REST + SSE| N
    E[Eureka : 8761] -. découverte .-> G
    E -. enregistrement .-> R
```

## Technologies et rôle de MS3

| Élément | Rôle dans ce projet |
|---|---|
| Java 17, Spring Boot, Spring Data JPA | API REST et règles de réservation/paiement |
| MySQL, base `ms3_db` | Stockage des réservations, paiements et événements Outbox |
| Eureka | Enregistrement de MS3 sous `ms3-reservations-payments` |
| Spring Cloud Gateway | Point d’entrée commun du frontend sur le port `8080` |
| OpenFeign | Requête synchrone de MS3 vers le catalogue MS2 |
| Apache Kafka | Transport asynchrone des confirmations/annulations vers MS7 |
| Swagger / OpenAPI | Exploration des routes REST |
| Angular | Dialogue de réservation, paiement et liste « Mes réservations » |

## Démarrage local

Le lancement normal se fait depuis IntelliJ ou Maven. Démarrer les dépendances nécessaires au scénario que l’on veut présenter :

1. MySQL (via XAMPP), port `3306`, base `ms3_db`.
2. Eureka, port `8761`.
3. MS2, port `8082` — nécessaire à la vérification du catalogue, du prix et de la capacité.
4. Kafka, accessible sur `localhost:9092` — nécessaire à l’envoi des notifications.
5. MS3, port `8083`.
6. API Gateway, port `8080`, pour appeler les routes via Eureka et avec le JWT.
7. MS7, port `8087`, et sa base PostgreSQL, si l’on veut afficher les notifications dans le frontend.

Depuis PowerShell, dans ce dossier :

```powershell
$env:DB_HOST = "localhost"
$env:DB_PORT = "3306"
$env:DB_NAME = "ms3_db"
$env:DB_USER = "root"
$env:DB_PASSWORD = ""
.\mvnw.cmd spring-boot:run
```

Les valeurs par défaut dans `src/main/resources/application.properties` sont `root` sans mot de passe, Eureka `http://localhost:8761/eureka/`, Kafka `localhost:9092`, et MS2 `http://localhost:8082`. Les identifiants de base peuvent être remplacés par les variables d’environnement ci-dessus. L’application crée ou met à jour son schéma avec Hibernate (`ddl-auto=update`).

### Adresses utiles

| Outil / service | Adresse locale |
|---|---|
| Eureka | `http://localhost:8761` |
| API Gateway | `http://localhost:8080` |
| Swagger Gateway (sélectionner MS3) | `http://localhost:8080/swagger-ui.html` |
| OpenAPI de MS3 via Gateway | `http://localhost:8080/ms3/v3/api-docs` |
| Swagger direct de MS3 | `http://localhost:8083/swagger-ui.html` |
| MS3 direct | `http://localhost:8083` |
| Kafka | `localhost:9092` |
| MS2 (configuration locale Feign) | `http://localhost:8082` |

Les routes de réservation et de paiement sont protégées par JWT lorsqu’elles passent par la Gateway. Dans Swagger, utiliser **Authorize** et fournir le jeton Bearer obtenu par la connexion MS1. Le serveur direct de MS3 est surtout utile au développement local.

## Intégration avec Eureka et API Gateway

Au démarrage, l’application MS3 s’enregistre auprès d’Eureka avec le nom `ms3-reservations-payments` et l’instance locale `localhost:8083`. La Gateway utilise ce nom de service dans ses routes `lb://` : elle peut donc acheminer les appels vers l’instance MS3 enregistrée, au lieu de demander au frontend d’appeler directement le port `8083`.

Les routes exposées par la Gateway sont :

| Chemin public | Service cible |
|---|---|
| `/api/reservations/**` | `ms3-reservations-payments` |
| `/api/paiements/**` | `ms3-reservations-payments` |
| `/ms3/v3/api-docs` | Documentation OpenAPI de MS3 |

La Gateway vérifie le JWT MS1 et transmet les informations d’identité dans les en-têtes internes `X-User-Id` et `X-User-Role`. Les routes de MS3 demandent une authentification. MS3 utilise `X-User-Id` pour s’assurer que la réservation annulée appartient au compte connecté.

## Appel synchrone OpenFeign vers MS2

Lors de la consultation des disponibilités et à la création d’une réservation, MS3 interroge MS2 en REST par son client `Ms2CatalogueClient` :

| Type | Route MS2 utilisée | Données récupérées |
|---|---|---|
| Activité | `GET /api/produits/{id}` | Prix adulte et capacité maximale |
| Offre | `GET /api/offresTouristiques/{id}` | Prix global et produits de l’offre |

Pour une offre composée de plusieurs produits, MS3 prend la capacité du produit ayant le moins de places. Les places occupées sont calculées dans MS3 en additionnant les réservations de l’activité ou de l’offre qui sont `EN_ATTENTE_PAIEMENT` ou `CONFIRMEE`. Les réservations annulées ou expirées ne comptent donc plus dans les places prises.

**Configuration actuelle :** le client Feign porte le nom Eureka `ms2-produit-offre-touristique`, mais `application.properties` fixe son URL de développement à `http://localhost:8082` afin d’éviter l’adresse de MS2 non joignable annoncée par Eureka sur cette machine. Les délais configurés sont de 2 secondes pour la connexion et 3 secondes pour la réponse. Les erreurs MS2 (publication absente, service indisponible ou données prix/capacité invalides) sont remontées par MS3 comme erreurs explicites.

Il s’agit d’un appel **synchrone** : MS3 attend la réponse de MS2 pour connaître le prix et vérifier qu’il reste assez de places avant de créer la réservation.

## Cycle de réservation et paiement

1. MS3 vérifie le type de réservation, l’identifiant réel de la publication MS2, la date future et le nombre de noms de participants.
2. MS3 consulte le prix et la capacité MS2 via Feign, puis calcule la disponibilité et le total (`prix unitaire × nombre de voyageurs`).
3. MS3 crée dans une transaction une réservation `EN_ATTENTE_PAIEMENT` et un paiement `EN_ATTENTE`. Une référence lisible du type `GDN-2026-00042` est attribuée.
4. Le frontend transmet le mode choisi : carte, PayPal ou paiement sur place.
5. Si le paiement simulé est accepté, le paiement passe à `VALIDE` et la réservation à `CONFIRMEE`. Le paiement sur place confirme aussi la réservation, mais son paiement reste `EN_ATTENTE`. En cas d’échec simulé, le paiement passe à `ECHOUE` et la réservation reste à payer : l’utilisateur peut réessayer.
6. À la confirmation, MS3 enregistre un événement de notification. Kafka le transmet ensuite à MS7.

Les modes carte et PayPal proposés par le frontend sont **des simulations de démonstration** : MS3 n’intègre pas de prestataire de paiement réel et ne débite aucune carte ni aucun compte PayPal. Les données de carte saisies dans le dialogue ne sont pas envoyées à l’API de paiement ; l’API reçoit l’identifiant de réservation, le mode et éventuellement le drapeau d’échec de simulation.

### Statuts

| Situation | Statut réservation | Statut paiement |
|---|---|---|
| Réservation créée, paiement pas encore fait | `EN_ATTENTE_PAIEMENT` | `EN_ATTENTE` |
| Paiement carte/PayPal simulé accepté | `CONFIRMEE` | `VALIDE` |
| Paiement refusé en simulation | `EN_ATTENTE_PAIEMENT` | `ECHOUE` |
| Règlement prévu sur place | `CONFIRMEE` | `EN_ATTENTE` |
| Annulation après paiement valide | `ANNULEE` | `REMBOURSE` (statut métier simulé) |
| Réservation laissée impayée plus de 30 minutes | `EXPIREE` | dernier statut conservé |

Une tâche planifiée passe les réservations impayées de plus de 30 minutes à `EXPIREE` (vérification par défaut chaque minute). Leur capacité est libérée parce que seules les réservations en attente de paiement et confirmées entrent dans le calcul des places occupées.

### Annulation

`PATCH /api/reservations/{id}/cancel` annule une réservation si elle appartient à l’utilisateur identifié, si elle est `CONFIRMEE` ou `EN_ATTENTE_PAIEMENT`, et si la demande arrive dans les 10 heures suivant la création de la réservation. Le motif est facultatif. Une réservation payée (`VALIDE`) passe au statut métier `REMBOURSE`. Le remboursement est enregistré dans MS3, mais aucun prestataire bancaire réel n’est appelé. L’API renvoie la réservation mise à jour. Les places sont libérées dans le calcul de disponibilité, sans modification de capacité dans MS2.

## Communication asynchrone avec Kafka et MS7

Le topic Kafka utilisé par défaut est **`reservation.confirmee`** (3 partitions, réplication locale 1). MS3 y envoie les événements métier après confirmation et après annulation ; les événements d’annulation peuvent signaler le remboursement. L’événement inclut notamment la source MS3, le type d’événement, les identifiants de réservation et client, le nombre de places, le montant, la date, le statut de paiement et l’indicateur de remboursement.

MS3 applique le **Transactional Outbox** : l’événement est enregistré dans `reservation_outbox_events` dans la même transaction que la confirmation ou l’annulation. Un dispatcher vérifie les événements en attente toutes les 5 secondes et les envoie à Kafka avec l’identifiant de réservation comme clé. En cas d’échec, il conserve l’événement et programme une nouvelle tentative avec délai croissant. Cela évite de perdre silencieusement une notification si Kafka est momentanément indisponible. Une livraison peut être répétée ; MS7 déduplique ses notifications à l’aide d’identifiants d’événement stables.

MS7 consomme `reservation.confirmee`, enregistre la notification dans PostgreSQL, puis peut la pousser en temps réel par SSE au navigateur connecté. Le frontend lit aussi la liste et le nombre de notifications via l’API MS7. Kafka ne relie donc pas directement Angular à MS3 : il transporte l’événement de MS3 au service de notifications MS7.

## API REST de MS3

Les routes peuvent être appelées avec le préfixe `http://localhost:8080` via Gateway, ou directement sur `http://localhost:8083` en développement.

### Réservations

| Méthode | Route | Fonction |
|---|---|---|
| `GET` | `/api/reservations/disponibilite?typeReservation=ACTIVITE&idActivite={id}` | Prix, capacité et places disponibles pour une activité |
| `GET` | `/api/reservations/disponibilite?typeReservation=OFFRE&idOffre={id}` | Disponibilité d’une offre |
| `POST` | `/api/reservations` | Créer une réservation et son paiement initial en attente |
| `GET` | `/api/reservations/client/{idClient}` | Lister les réservations du touriste |
| `GET` | `/api/reservations/{id}` | Détail d’une réservation |
| `GET` | `/api/reservations?statut=CONFIRMEE` | Lister/filtrer les réservations |
| `PUT` | `/api/reservations/{id}/participants` | Modifier les participants si la réservation le permet |
| `PATCH` | `/api/reservations/{id}/cancel` | Annuler avec un motif facultatif |
| `DELETE` | `/api/reservations/{id}` | Supprimer une réservation annulée ou expirée |

Exemple de création — remplacer les identifiants par ceux du compte MS1 et du catalogue MS2 utilisés dans l’environnement :

```json
{
  "idClient": 1,
  "typeReservation": "ACTIVITE",
  "idActivite": 1,
  "idOffre": null,
  "nombrePlaces": 1,
  "participants": ["Exemple Touriste"],
  "dateExperience": "2027-01-15T10:00:00"
}
```

### Paiements

| Méthode | Route | Fonction |
|---|---|---|
| `POST` | `/api/paiements` | Effectuer ou simuler le paiement d’une réservation |
| `GET` | `/api/paiements/{id}` | Détail d’un paiement |
| `GET` | `/api/paiements/reservation/{idReservation}` | Paiements d’une réservation |

Exemple de paiement simulé :

```json
{
  "idReservation": 1,
  "mode": "CARTE_BANCAIRE",
  "simulationEchec": false
}
```

Valeurs de `mode` : `CARTE_BANCAIRE`, `PAYPAL`, `ESPECES`. Pour vérifier le scénario refusé en Swagger, mettre `simulationEchec` à `true` ; la réservation doit rester `EN_ATTENTE_PAIEMENT`.

### Migration MySQL des statuts de paiement

Une ancienne base de MS3 pouvait créer `paiements.statut` et `paiements.mode` comme des colonnes MySQL `ENUM`. La colonne `statut` ne connaissait alors pas `REMBOURSE` et `mode` ne connaissait pas `PAYPAL`. Lors de l’annulation d’une réservation payée, l’écriture de `REMBOURSE` échouait et l’API renvoyait HTTP 500. Pour une base existante, exécuter une fois cette migration. Elle conserve les paiements déjà enregistrés et convertit les colonnes pour accepter les valeurs métier :

```sql
ALTER TABLE paiements
  MODIFY COLUMN mode VARCHAR(32) NULL,
  MODIFY COLUMN statut VARCHAR(20) NULL;
```

L’entité JPA `Paiement` force maintenant le stockage des enums en `VARCHAR`, afin que les nouvelles bases créent aussi des colonnes compatibles avec les évolutions de statuts.

Cette migration a été appliquée à la base locale `ms3_db` sur le port MySQL `3306`. Après l’avoir appliquée sur une autre base, redémarrer MS3 pour recharger le mapping JPA. Le délai d’annulation est de 10 heures à partir de `dateReservation` ; les réservations plus anciennes que cette fenêtre ne peuvent plus être annulées depuis l’application.

## Ce qui est réalisé dans le frontend Angular

- Le bouton **Réserver** depuis une fiche catalogue ouvre un parcours de réservation intégré au thème Guidini, tout en gardant la navigation du touriste.
- Le dialogue récupère l’identité du touriste connecté, l’article sélectionné, le nombre de voyageurs et les participants. Il demande à MS3 la disponibilité et le prix à jour ; les identifiants réels du produit/offre MS2 sont utilisés.
- Dans l’interface actuelle, la date d’expérience est fixée automatiquement à sept jours après l’ouverture du formulaire et envoyée à MS3 ; le dialogue ne montre pas de champ de date/heure.
- Le récapitulatif affiche le prix unitaire et le total, puis propose carte (simulation), PayPal (simulation) ou règlement sur place.
- Après validation, l’interface affiche la confirmation de réservation/paiement. Une réservation confirmée produit l’événement Kafka qui permet à MS7 de créer la notification.
- Le lien **Mes réservations** affiche l’historique du touriste, les références, dates, montants, statuts et actions correspondant à l’état : finaliser un paiement en attente, consulter les détails, annuler si les règles le permettent, afficher/imprimer le reçu, ou réserver à nouveau.
- La cloche utilise le service MS7 pour l’historique, le compteur non lu et le flux SSE des nouvelles notifications.

L’API Angular `ReservationsApi` utilise des chemins `/api/...` relatifs : en développement le proxy Angular les dirige vers la Gateway `localhost:8080`.

## Présentation Swagger

1. Démarrer MySQL, Eureka, MS2, Kafka, MS3 et la Gateway ; démarrer MS7 avec PostgreSQL pour montrer aussi la notification.
2. Vérifier dans Eureka que `MS3-RESERVATIONS-PAYMENTS` est `UP` sur le port `8083`.
3. Ouvrir `http://localhost:8080/swagger-ui.html`, sélectionner la documentation MS3 et cliquer sur **Authorize** avec un JWT de test.
4. Lire `GET /api/reservations/disponibilite` avec un vrai identifiant d’activité ou d’offre MS2 : montrer que le tarif et les places viennent du catalogue.
5. Créer une réservation avec un compte MS1 existant, une date future et autant de participants que de places. Vérifier `EN_ATTENTE_PAIEMENT` et le paiement `EN_ATTENTE`.
6. Appeler `POST /api/paiements` avec `simulationEchec: true` pour illustrer l’échec et la possibilité de réessayer, puis payer avec `simulationEchec: false`.
7. Vérifier la réservation `CONFIRMEE`, le message de publication Kafka dans le terminal MS3, puis la notification MS7 / cloche Angular.
8. Montrer le paiement sur place (réservation confirmée, paiement toujours en attente), puis, si une réservation de test convient, l’annulation et l’événement de notification correspondant.

## Organisation du code

```text
src/main/java/com/guideme/ms3_reservations_payments/
  client/       client Feign et DTO de réponse MS2
  config/       Kafka, OpenAPI, CORS, planification
  controller/   routes REST de réservation et de paiement
  dto/          contrats de requête/réponse REST
  entity/       réservation, paiement, Outbox
  enums/        types et statuts métier
  exception/    erreurs métier et réponses HTTP
  messaging/    événement, publication Kafka et dispatcher Outbox
  repository/   accès MySQL via Spring Data JPA
  service/      règles métier, disponibilité, annulation, expiration
```

Frontend : `Frontend/guideme-frontend/src/app/ms3-reservations-payments/`.
