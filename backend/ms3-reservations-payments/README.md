# MS3 - Réservations et Paiements (Guidini)

Microservice Spring Boot qui gère les **réservations** d'activités ou d'offres touristiques et leurs **paiements**.
Il appartient à la plateforme Guidini (architecture microservices) et possède sa propre base **MySQL**.

## Technologies

| Rôle | Technologie |
|---|---|
| Framework | Spring Boot 4.1.2, Java 17 |
| Base de données | MySQL 8 (base `ms3_db`) |
| Messagerie asynchrone | Apache Kafka |
| Découverte de services | Eureka Server |
| Passerelle API | Spring Cloud Gateway |
| Appels synchrones | OpenFeign (clients métier raccordés après validation des contrats) |
| Documentation de l'API | Swagger (springdoc-openapi) |
| Conteneurisation | Docker, Docker Compose |
| Tests | JUnit 5, Mockito |

## Lancer le service

### Avec Docker (recommandé)

Prérequis : Docker Desktop ouvert.

```
docker compose up -d --build
```

Cette commande démarre Eureka, l'API Gateway, MySQL, Kafka et MS3. Pour arrêter : `docker compose down`.

### En développement avec XAMPP (service lancé depuis Maven)

```
$env:DB_USER = "root"
$env:DB_PASSWORD = ""
.\mvnw.cmd spring-boot:run
```

Démarrer MySQL dans le panneau XAMPP, puis créer la base `ms3_db` dans phpMyAdmin. Adapter `DB_USER` et `DB_PASSWORD` aux identifiants MySQL configurés dans XAMPP. MS3 utilise `localhost:3307` par défaut. Pour utiliser Eureka et Kafka, démarrer également les conteneurs d'infrastructure avec Docker Compose.

Pour utiliser la configuration Docker préexistante à la place de XAMPP :

```
docker compose up -d --build
```

### Adresses utiles

| Quoi | Adresse |
|---|---|
| Swagger UI | http://localhost:8083/swagger-ui.html |
| API | http://localhost:8083/api |
| Eureka Dashboard | http://localhost:8761 |
| API Gateway | http://localhost:8080 |
| Kafka | localhost:9092 |
| MySQL Docker | localhost:3307 (root / root, base `ms3_db`) |
| MySQL XAMPP | localhost:3307 (identifiants XAMPP, base `ms3_db`) |

## Endpoints

### Réservations

| Méthode | Route | Description | Codes |
|---|---|---|---|
| POST | /api/reservations | Créer une réservation | 201, 400 |
| GET | /api/reservations | Lister (filtre optionnel `?statut=CONFIRMEE`) | 200, 400 |
| GET | /api/reservations/{id} | Consulter une réservation | 200, 404 |
| GET | /api/reservations/client/{idClient} | Historique d'un client | 200, 404 |
| PUT | /api/reservations/{id}/participants | Modifier les participants | 200, 400, 404, 409 |
| PATCH | /api/reservations/{id}/annulation | Annuler (avec remboursement) | 200, 404, 409 |
| DELETE | /api/reservations/{id} | Supprimer (ANNULEE ou EXPIREE uniquement) | 204, 404, 409 |

### Paiements

| Méthode | Route | Description | Codes |
|---|---|---|---|
| POST | /api/paiements | Payer une réservation | 201, 400, 404, 409 |
| GET | /api/paiements/{id} | Consulter un paiement | 200, 404 |
| GET | /api/paiements/reservation/{idReservation} | Paiements d'une réservation | 200, 404 |

Format des erreurs :

```json
{
  "timestamp": "2026-11-19T10:00:00",
  "status": 404,
  "error": "Not Found",
  "message": "Réservation 999 introuvable",
  "path": "/api/reservations/999"
}
```

## Règles métier

- **Montant** : prix unitaire x nombre de places. Exemple : 3 places à 50 TND = **150 TND**.
- **Participants** : leur nombre doit être égal au nombre de places (sinon 400).
- **Statuts d'une réservation** : `EN_ATTENTE_PAIEMENT`, `CONFIRMEE`, `ANNULEE`, `EXPIREE`.
- **Paiement** : le montant est pris dans la réservation (jamais dans la requête). Un paiement valide passe la réservation à `CONFIRMEE`. Un second paiement est refusé (409).
- **Expiration** : une réservation non payée au bout de **15 minutes** passe à `EXPIREE` (tâche planifiée toutes les minutes).
- **Remboursement** à l'annulation, calculé depuis la date de réservation :

| Situation | Remboursement | Exemple (150 TND) |
|---|---|---|
| Non payée | 0 % | 0 TND |
| Payée, annulée dans les 24 h | 100 % | 150 TND |
| Payée, annulée après 24 h | 50 % | 75 TND |

## Communication entre services

### Asynchrone (Apache Kafka)

Quand un paiement est validé, le service publie l'événement « réservation confirmée ».

| Élément | Valeur |
|---|---|
| Topic | `reservation.confirmee` |
| Clé du message | identifiant de réservation |
| Partitions | 3 |
| Réplication (local) | 1 |

```json
{"idReservation":2,"idClient":1,"nombrePlaces":3,"montantTotal":150.00,"dateConfirmation":"2026-11-19T20:59:37.2823787"}
```

L'événement est écrit dans la table outbox dans la même transaction MySQL que le paiement. Un dispatcher l'envoie à Kafka toutes les 5 secondes et applique un délai exponentiel entre les tentatives en cas d'indisponibilité. Après redémarrage, les événements encore en attente sont repris automatiquement. La livraison est au moins une fois : un consommateur doit traiter `idReservation` de façon idempotente.

### Découverte et appels synchrones

MS3 s'enregistre auprès d'Eureka sous `ms3-reservations-payments`. La Gateway expose les routes `/api/reservations/**` et `/api/paiements/**` sur le port 8080 et les résout via Eureka. OpenFeign est activé avec des délais bornés ; les clients métier MS1/MS2 seront ajoutés après validation de leurs contrats REST.

## Tests

```
./mvnw test -Dtest=ReservationServiceTest,PaiementServiceTest
```

14 tests unitaires sur les règles métier (montants, remboursements, expiration, conflits, publication de l'événement).

## Structure du code

```
src/main/java/com/guideme/ms3_reservations_payments/
  config/       Kafka et planification
  controller/   endpoints REST
  dto/          objets de requête et de réponse
  entity/       Reservation, Paiement
  enums/        TypeReservation, StatutReservation, StatutPaiement, ModePaiement
  exception/    exceptions métier et gestion globale des erreurs
  messaging/    événements Kafka et dispatcher outbox
  repository/   accès à MySQL (Spring Data JPA)
  service/      logique métier et publication durable des événements
```

## État d'avancement

Fait : entités, API REST, paiements, annulation et remboursement, expiration, Kafka, Eureka, API Gateway, OpenFeign, Swagger, tests, Docker.

À venir (travail commun du groupe) : Config Server, Eureka, appel synchrone de MS2 (prix et disponibilité, aujourd'hui prix provisoire de 50 TND par place), API Gateway, Keycloak.
