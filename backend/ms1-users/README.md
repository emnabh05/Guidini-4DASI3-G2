
# MS1 – Utilisateurs (ms1-users)

Microservice de gestion des utilisateurs de la plateforme **Guidini** (réservation d'activités touristiques en Tunisie).

## Fonctionnalités

- Inscription et gestion des utilisateurs (touristes, prestataires, admin)
- Gestion des profils (touristes et professionnels)
- Dépôt et validation des documents professionnels (validation par l'admin)
- Recherche d'utilisateurs
- Documentation de l'API avec Swagger

## Technologies

- Java 17, Spring Boot 4.0.9
- Spring Data JPA, Hibernate, Bean Validation
- MySQL
- Spring Cloud Netflix Eureka (service discovery)
- Springdoc OpenAPI (Swagger)
- Maven

## Architecture

| Composant | Port | Rôle |
|---|---|---|
| eureka-server | 8761 | Registre des microservices |
| ms1-users | 8081 | Gestion des utilisateurs |

MS1 s'enregistre automatiquement auprès d'Eureka sous le nom `MS1-USERS`.

## Prérequis

- JDK 17
- MySQL (base `guidini`)
- Eureka server lancé (`backend/eureka-server`)

## Configuration

Fichier `src/main/resources/application.properties` :

| Propriété | Valeur |
|---|---|
| `server.port` | 8081 |
| `spring.datasource.url` | `jdbc:mysql://localhost:3306/guidini` |
| `spring.datasource.username` | variable d'environnement `DB_USER` (défaut `root`) |
| `spring.datasource.password` | variable d'environnement `DB_PASSWORD` |
| `eureka.client.service-url.defaultZone` | `http://localhost:8761/eureka/` |

## Lancement

1. Démarrer MySQL.
2. Lancer Eureka :
   ```
   cd backend/eureka-server
   ./mvnw spring-boot:run
   ```
3. Lancer MS1 :
   ```
   cd backend/ms1-users
   ./mvnw spring-boot:run
   ```
4. Vérifier : `http://localhost:8761` doit afficher **MS1-USERS** avec le statut **UP**.

## Documentation de l'API

Swagger UI : `http://localhost:8081/swagger-ui.html`

## Endpoints principaux

La documentation interactive complète est disponible sur Swagger : `http://localhost:8081/swagger-ui.html`

### Utilisateurs (`/api/utilisateurs`)

| Méthode | URL | Description |
|---|---|---|
| POST | `/api/utilisateurs` | Créer un utilisateur (inscription) |
| GET | `/api/utilisateurs` | Lister tous les utilisateurs |
| GET | `/api/utilisateurs/{id}` | Récupérer un utilisateur par id |
| PUT | `/api/utilisateurs/{id}` | Modifier un utilisateur |
| DELETE | `/api/utilisateurs/{id}` | Supprimer un utilisateur |

### Profil touriste

| Méthode | URL | Description |
|---|---|---|
| POST | `/api/utilisateurs/{idUtilisateur}/profil-touriste` | Créer le profil touriste |
| GET | `/api/utilisateurs/{idUtilisateur}/profil-touriste` | Consulter le profil touriste |
| PUT | `/api/utilisateurs/{idUtilisateur}/profil-touriste` | Modifier le profil touriste |
| DELETE | `/api/utilisateurs/{idUtilisateur}/profil-touriste` | Supprimer le profil touriste |

### Profil professionnel

| Méthode | URL | Description |
|---|---|---|
| POST | `/api/utilisateurs/{idUtilisateur}/profil-professionnel` | Créer le profil professionnel |
| GET | `/api/utilisateurs/{idUtilisateur}/profil-professionnel` | Consulter le profil professionnel |
| PUT | `/api/utilisateurs/{idUtilisateur}/profil-professionnel` | Modifier le profil professionnel |
| DELETE | `/api/utilisateurs/{idUtilisateur}/profil-professionnel` | Supprimer le profil professionnel |

### Prestataire

| Méthode | URL | Description |
|---|---|---|
| POST | `/api/utilisateurs/{idUtilisateur}/prestataire` | Créer le prestataire |
| GET | `/api/utilisateurs/{idUtilisateur}/prestataire` | Consulter le prestataire |
| PUT | `/api/utilisateurs/{idUtilisateur}/prestataire` | Modifier le prestataire |
| DELETE | `/api/utilisateurs/{idUtilisateur}/prestataire` | Supprimer le prestataire |

### Documents professionnels

| Méthode | URL | Description |
|---|---|---|
| POST | `/api/documents` | Déposer un document professionnel |
| GET | `/api/documents/mes-documents` | Lister mes documents |
| GET | `/api/documents/{id}/fichier` | Télécharger le fichier (propriétaire ou admin) |

### Administration (validation des documents)

| Méthode | URL | Description |
|---|---|---|
| GET | `/api/admin/documents` | Lister les documents à valider |
| PUT | `/api/admin/documents/{id}/validation` | Valider ou refuser un document |

### Recherche

| Méthode | URL | Description |
|---|---|---|
| GET | `/api/professionnels` | Rechercher des professionnels |


## Modèle de données

Tables : `ms1_utilisateurs`, `ms1_profils_touristes`, `ms1_profils_professionnels`, `ms1_prestataires`, `ms1_documents_professionnels`, `ms1_documents_fichiers`.

## Communication inter-services

- **Eureka** : enregistrement du service (fait)
- **OpenFeign** (synchrone) : A COMPLÉTER
- **RabbitMQ** (asynchrone) : A COMPLÉTER

## Auteur

Islem Somai – 4DASI3, groupe G2