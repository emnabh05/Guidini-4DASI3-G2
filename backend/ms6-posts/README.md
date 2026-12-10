# MS6 – Publications & Commentaires (`ms6-posts`)

Microservice de l'espace communautaire de **Guidini** (port `8086`), enregistré dans **Eureka** (`8761`), exposé via l'**API Gateway** (`8080`) et intégré au frontend Angular (`/communaute`, port `4200`).

---

## Ce qui a été implémenté

### 1. Sécurité par en-têtes Gateway (`X-User-Id` & `X-User-Role`)
- `PostRequest` et `CommentaireRequest` **n'acceptent plus `idAuteur` dans le corps JSON** : impossible d'usurper l'identité d'un autre membre.
- `AccesUtilisateur` lit exclusivement l'en-tête `X-User-Id` injecté par l'API Gateway après validation du JWT MS1 :
  - Toute écriture (`POST`, `PUT`, `PATCH`, `DELETE`) sans `X-User-Id` valide renvoie **`401 Unauthorized`**.
  - Les modifications, changements de statut et suppressions vérifient que l'utilisateur est bien l'auteur (**`403 Forbidden`** sinon ; le rôle `ADMIN` peut supprimer un contenu pour modération).
- Sur l'API Gateway (`backend/api-gateway`) :
  - Routage de `/api/posts/**` et `/api/commentaires/**` vers `lb://ms6-posts`.
  - Lecture publique (`GET /api/posts`, `GET /api/posts/**`, `GET /api/commentaires/**`), écriture authentifiée (`authenticated()`).

### 2. Communication inter-services (OpenFeign & Kafka)
- **OpenFeign vers `ms1-users`** (`Ms1UsersClient`, `@EnableFeignClients`, service `ms1-users` découvert via Eureka ou `MS1_URL`) :
  - Vérifie l'existence de l'auteur lors de la publication / du commentaire (`400` si `ms1-users` confirme que l'utilisateur n'existe pas).
  - Enrichit `PostResponse` et `CommentaireResponse` avec `auteurNom`, `auteurPrenom`, `auteurNomComplet`, `auteurRole`, `auteurInitiales` (cache 60 s et repli local si `ms1-users` est temporairement indisponible).
- **Kafka** (`KafkaConfig`, `CommentaireEvent`, `CommentaireEventProducer`) :
  - Publie un événement `COMMENT_ADDED` sur le topic `ms6.commentaire.events` (configurable via `ms6.kafka.topic.commentaires`) lorsqu'un membre commente le post d'un autre auteur, afin que `ms7-complaints-notifications` puisse notifier l'auteur.
  - Envoi non bloquant avec timeouts courts si le broker Kafka n'est pas lancé en local.

### 3. Visibilité multi-utilisateurs & Métadonnées
- Portées sur `GET /api/posts` (`portee=TOUS | MIENS | AUTRES`) :
  - `TOUS` : tous les posts `PUBLIE` + les `BROUILLON` et `ARCHIVE` de l'utilisateur connecté (`X-User-Id`).
  - `MIENS` : uniquement les posts de l'utilisateur connecté (tous statuts).
  - `AUTRES` : uniquement les posts `PUBLIE` des autres utilisateurs.
- Comptage batch des commentaires (`nombreCommentaires`) et `dateModification`.

### 4. Swagger, Actuator, Logs & Page d'accueil
- **Swagger / OpenAPI** (`springdoc-openapi-starter-webmvc-ui`, `OpenApiConfig`) :
  - Direct : `http://localhost:8086/swagger-ui.html`
  - Portail unifié Gateway (`ms6-docs` → `/ms6/v3/api-docs`) : `http://localhost:8080/swagger-ui.html`
- **Actuator** (`spring-boot-starter-actuator`) :
  - `/actuator/health`, `/actuator/info`, `/actuator/metrics` et `eureka.client.healthcheck.enabled=true`.
- **Logs SQL maîtrisés** : `spring.jpa.show-sql=false` et `spring.jpa.open-in-view=false`.
- **Accueil & 404 JSON** (`AccueilController`, `GlobalExceptionHandler`) : `GET /` retourne l'état du service en JSON ; les routes inconnues retournent un `ErrorResponse` JSON `404`.

---

## Routes exposées (via Gateway `8080` ou direct `8086`)

### Publications (`/api/posts`)
| Méthode | Route | Accès | Description |
|---|---|---|---|
| `GET` | `/api/posts` | Public | Liste les publications (`statut`, `portee=TOUS\|MIENS\|AUTRES`, `viewerId` / `X-User-Id`) |
| `GET` | `/api/posts/{id}` | Public (`PUBLIE`) / Auteur | Détail d'une publication et nombre de commentaires |
| `GET` | `/api/posts/auteur/{idAuteur}` | Public (`PUBLIE`) / Auteur | Publications d'un auteur donné |
| `POST` | `/api/posts` | Authentifié (`X-User-Id`) | Crée une publication (`PUBLIE` ou `BROUILLON`) |
| `PUT` | `/api/posts/{id}` | Auteur (`X-User-Id`) | Modifie titre, contenu et image |
| `PATCH` | `/api/posts/{id}/statut` | Auteur (`X-User-Id`) | Change le statut (`PUBLIE`, `BROUILLON`, `ARCHIVE`) |
| `DELETE` | `/api/posts/{id}` | Auteur ou `ADMIN` | Supprime la publication et ses commentaires |

### Commentaires (`/api/posts/{idPost}/commentaires` & `/api/commentaires`)
| Méthode | Route | Accès | Description |
|---|---|---|---|
| `GET` | `/api/posts/{idPost}/commentaires` | Public | Liste les commentaires d'une publication publiée |
| `POST` | `/api/posts/{idPost}/commentaires` | Authentifié (`X-User-Id`) | Ajoute un commentaire ou une réponse (`idCommentaireParent`) et publie sur Kafka |
| `GET` | `/api/commentaires/{id}` | Public | Détail d'un commentaire |
| `GET` | `/api/commentaires/{id}/reponses` | Public | Réponses directes à un commentaire |
| `PUT` | `/api/commentaires/{id}` | Auteur (`X-User-Id`) | Modifie le contenu d'un commentaire |
| `DELETE` | `/api/commentaires/{id}` | Auteur ou `ADMIN` | Supprime un commentaire et ses réponses en cascade |

### Infrastructure
| Méthode | Route | Description |
|---|---|---|
| `GET` | `/` | État du service et liste des endpoints principaux |
| `GET` | `/actuator/health` | État de santé Actuator (utilisé par Eureka) |
| `GET` | `/swagger-ui.html` | Documentation interactive OpenAPI |

---

## Prérequis & Configuration MySQL

`src/main/resources/application.properties` :
- `spring.datasource.url=jdbc:mysql://localhost:3306/guideme_ms6?createDatabaseIfNotExist=true`
- `spring.datasource.username=${DB_USER:root}`
- `spring.datasource.password=${DB_PASSWORD:}`

> **Si votre MySQL tourne sur le port `3308` avec mot de passe `root` :**
> ```powershell
> $env:SPRING_DATASOURCE_URL="jdbc:mysql://localhost:3308/guideme_ms6?createDatabaseIfNotExist=true"
> $env:DB_PASSWORD="root"
> ```

---

## Lancement

1. **Eureka Server (`8761`)** : `cd backend/eureka-server; mvn spring-boot:run`
2. **MS1 – Users (`8081`)** : `cd backend/ms1-users; mvn spring-boot:run`
3. **MS6 – Posts (`8086`)** : `cd backend/ms6-posts; mvn spring-boot:run`
4. **API Gateway (`8080`)** : `cd backend/api-gateway; mvn spring-boot:run`
5. **Frontend Angular (`4200`)** : `cd Frontend/guideme-frontend; npm start`

---

## Comment tester

### 1. Tests automatisés (`ms6-posts`, H2 en mémoire — sans MySQL requis)
```powershell
cd backend/ms6-posts
./mvnw test
```
Exécute `Ms6PostsApplicationTests` (chargement du contexte Spring Boot), `PostServiceTest`, `CommentaireServiceTest` et `PostControllerTest`.

### 2. Vérifier Eureka, Actuator & Swagger
- **Eureka** : `http://localhost:8761` → `MS6-POSTS`, `MS1-USERS` et `API-GATEWAY` doivent être **UP**.
- **Actuator Health** : `http://localhost:8086/actuator/health` → `{"status":"UP", ...}`.
- **Swagger direct** : `http://localhost:8086/swagger-ui.html`.
- **Swagger unifié Gateway** : `http://localhost:8080/swagger-ui.html` (sélectionner `ms6-posts`).

### 3. Tester la sécurité & la Gateway (`8080`)
1. **Lecture publique (`200 OK`)** :
   ```powershell
   Invoke-RestMethod -Uri "http://localhost:8080/api/posts" -Method Get
   ```
2. **Création sans JWT via Gateway (`401`) / appel direct sans `X-User-Id` (`401`)** :
   ```powershell
   curl.exe -i -X POST http://localhost:8080/api/posts -H "Content-Type: application/json" -d "{\"titre\":\"Test\",\"contenu\":\"Sans token\"}"
   curl.exe -i -X POST http://localhost:8086/api/posts -H "Content-Type: application/json" -d "{\"titre\":\"Test\",\"contenu\":\"Sans header\"}"
   ```
3. **Connexion MS1 + Publication authentifiée via Gateway (`201 Created`)** :
   ```powershell
   $login = Invoke-RestMethod -Uri "http://localhost:8080/api/auth/login" -Method Post -ContentType "application/json" -Body '{"email":"admin@guidini.tn","motDePasse":"Admin123!"}'
   $headers = @{ Authorization = "Bearer $($login.token)" }
   Invoke-RestMethod -Uri "http://localhost:8080/api/posts" -Method Post -Headers $headers -ContentType "application/json" -Body '{"titre":"Bienvenue sur Guidini","contenu":"Post sécurisé via Gateway + OpenFeign !","statut":"PUBLIE"}'
   ```
4. **Modification interdite par un autre utilisateur (`403 Forbidden`)** :
   ```powershell
   curl.exe -i -X PUT http://localhost:8086/api/posts/1 -H "X-User-Id: 999" -H "Content-Type: application/json" -d "{\"titre\":\"Hack\",\"contenu\":\"Refusé\"}"
   ```

### 4. Tester dans le navigateur (`http://localhost:4200/communaute`)
1. Ouvrir **http://localhost:4200/communaute** : les publications `PUBLIE` apparaissent avec nom complet, rôle, date relative et compteur de commentaires.
2. Se connecter avec un compte A sur **http://localhost:4200/login**, créer un post public et un brouillon sur `/communaute`.
3. Se déconnecter et se connecter avec un compte B : le post public de A est visible avec le nom et le rôle de A (sans son brouillon et sans boutons Modifier/Supprimer), et B peut publier ses propres posts et commenter ceux de A.
