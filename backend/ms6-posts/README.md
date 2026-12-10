# MS6 – Posts & Comments (`ms6-posts`)

**MS6 (`ms6-posts`)** is the **Community & Forum microservice** of the **Guidini** platform.  
It manages travel posts (`Post`), nested comments/replies (`Commentaire`), multi-user feed visibility, author identity enrichment via **OpenFeign** (`ms1-users`), service discovery via **Eureka**, centralized security via **API Gateway** (`X-User-Id` / `X-User-Role`), asynchronous comment notifications via **Apache Kafka**, API documentation via **Swagger / OpenAPI**, health monitoring via **Spring Boot Actuator**, and the Angular Community UI (`/communaute`).

---

## 1. Architecture Overview & How Everything Connects

```text
+-------------------+      JWT Bearer      +------------------------+      lb://ms6-posts      +--------------------+
| Angular Frontend  | -------------------> |      API Gateway       | -------------------------> |     ms6-posts      |
| :4200/communaute  |                      |         :8080          |   X-User-Id, X-User-Role   |       :8086        |
+-------------------+                      +------------------------+                            +--------------------+
                                                      |                                             |      |       |
                                                      | discovers services                          |      |       |
                                                      v                                             v      |       v
                                           +------------------------+   registers & health   +----------+  |  +--------+
                                           |     Eureka Server      | <--------------------- |  MySQL   |  |  | Kafka  |
                                           |         :8761          |                        | guideme_ |  |  | :9092  |
                                           +------------------------+                        |   ms6    |  |  +--------+
                                                      ^                                      +----------+  |  topic:
                                                      | OpenFeign (lb://ms1-users)                         |  ms6.commentaire.events
                                                      +----------------------------------------------------+
                                                                       resolves/verifies author (name, role)
```

### What each component means and why it exists

1. **Eureka Client (`spring-cloud-starter-netflix-eureka-client`)**
   - **What it means**: Instead of hardcoding IP addresses and ports everywhere, every microservice registers itself in the **Eureka Registry** (`http://localhost:8761`) under a logical name (`ms6-posts`, `ms1-users`, `api-gateway`).
   - **How it works in MS6**:
     - Configured in `pom.xml` (`spring-cloud-dependencies` `2025.1.4`) and `application.properties` (`spring.application.name=ms6-posts`, `eureka.client.service-url.defaultZone=${EUREKA_URL:http://localhost:8761/eureka/}`, `eureka.instance.prefer-ip-address=true`).
     - When `ms6-posts` starts, it registers as **`MS6-POSTS`** in Eureka.
     - Both the **API Gateway** (`lb://ms6-posts`) and **OpenFeign** (`@FeignClient(name = "ms1-users")`) ask Eureka where the running instance is.

2. **API Gateway Routing & JWT Security (`backend/api-gateway`)**
   - **What it means**: The frontend never needs to call `ms6-posts` (`8086`) directly. Every request goes through **port `8080`** (`api-gateway`), which handles CORS, JWT validation, and routing in one place.
   - **How it works**:
     - `application.properties` defines route `ms6-posts`: `/api/posts/**` and `/api/commentaires/**` → `lb://ms6-posts`.
     - `SecurityConfig.java`:
       - `GET /api/posts`, `GET /api/posts/**`, `GET /api/commentaires/**` are **public** (`permitAll`), so visitors can browse published posts and read comments without signing in.
       - `POST`, `PUT`, `PATCH`, `DELETE` on `/api/posts/**` and `/api/commentaires/**` **require authentication** (`.authenticated()`).
     - `IdentityHeadersWebFilter` validates the `Authorization: Bearer <JWT>` token issued by `ms1-users`, strips any spoofed headers from the client, and injects trusted **`X-User-Id`** and **`X-User-Role`** headers before forwarding the request to `ms6-posts`.

3. **Backend Security & Ownership (`AccesUtilisateur`, `PostController`, `CommentaireController`)**
   - **What it means**: Previously, `idAuteur` was sent in the JSON body (`PostRequest`), meaning anyone could pretend to be another user or edit/delete someone else's post. Now, **author identity comes strictly from the Gateway's `X-User-Id` header**.
   - **How it works**:
     - `PostRequest` and `CommentaireRequest` **do not accept `idAuteur`**.
     - `AccesUtilisateur.identifiant(request)` reads `X-User-Id`:
       - Missing or invalid `<= 0` → throws `UnauthorizedException` (**`401 Unauthorized`**).
     - `PostService` & `CommentaireService` verify ownership on every `PUT`, `PATCH`, and `DELETE`:
       - If `X-User-Id != entity.getIdAuteur()` → throws `ForbiddenException` (**`403 Forbidden`**).
       - **Admin moderation**: On `DELETE` (posts and comments), a user with `X-User-Role: ADMIN` is also allowed to delete content.
     - On `GET` endpoints, `AccesUtilisateur.identifiantOptionnel(request, viewerId)` reads `X-User-Id` (or optional `viewerId`) so authenticated users see their own drafts/archived posts while anonymous users only see `PUBLIE` posts.

4. **Inter-Service Communication #1 — OpenFeign to `ms1-users` (`Ms1UsersClient`, `AuteurService`)**
   - **What it means**: **OpenFeign** is a declarative synchronous HTTP client integrated with Eureka. Because `ms6-posts` only stores `idAuteur` (a user ID from `ms1-users`), it calls `ms1-users` to verify authors and fetch their real names and roles (`TOURISTE`, `PRESTATAIRE`, `GUIDE`, `CHAUFFEUR`, `ADMIN`).
   - **How it works**:
     - `@EnableFeignClients` is enabled on `Ms6PostsApplication`.
     - `Ms1UsersClient` (`@FeignClient(name = "ms1-users", url = "${ms1.url:}")`) calls `GET /api/utilisateurs/{id}`.
       - When `ms1.url` is empty (default), Feign discovers `ms1-users` automatically via Eureka.
       - Setting `MS1_URL=http://localhost:8081` overrides discovery with a fixed URL.
     - `AuteurService.verifierEtResoudre(...)`:
       - Called on post/comment creation: if `ms1-users` responds `404 Not Found`, MS6 rejects the request with `400 Bad Request` (`Utilisateur X introuvable dans MS1`).
       - Caches resolved authors in memory for **60 seconds** (`ConcurrentHashMap`) to avoid repeated network calls when loading feeds.
       - **Resilience / Degraded mode**: If `ms1-users` is temporarily unreachable, `AuteurService` falls back gracefully to the snapshot fields stored on `Post`/`Commentaire` (or `Utilisateur n°X`) so MS6 never crashes.

5. **Inter-Service Communication #2 — Apache Kafka with Transactional Outbox (`EvenementOutbox`, `CommentaireEventOutbox`, `CommentaireEventProducer`)**
   - **What it means**: **Kafka** provides asynchronous, decoupled notifications when someone comments on another user's post. Using the **Transactional Outbox** pattern guarantees that **no event is lost if Kafka is down** and **no ghost event is sent if the DB transaction rolls back**.
   - **How it works**:
     - `KafkaConfig` declares the topic `ms6.commentaire.events` (3 partitions, 1 replica, configurable via `ms6.kafka.topic.commentaires`).
     - In the same JPA transaction as `CommentaireService.ajouterCommentaire(...)`, `CommentaireEventOutbox.enregistrer(...)` (`@Transactional(propagation = Propagation.MANDATORY)`) writes a row into `commentaire_event_outbox` (`cle = idPost`, `payload = CommentaireEvent` JSON, `creeLe`).
       - Skips if the commenter is the post author (no self-notification) or if `ms6.kafka.enabled=false`.
       - Builds `CommentaireEvent` (`schemaVersion=1`, `source="MS6"`, `eventId="ms6:commentaire:<idCommentaire>"`, `eventType="COMMENT_ADDED"`, `postId`, `postTitle`, `commentaireId`, `auteurCommentaireId`, `auteurCommentaireNom`, `recipientId`, `timestamp` as ISO 8601 UTC string).
     - `CommentaireEventProducer` (`@Scheduled(fixedDelayString = "${ms6.kafka.publication.interval-ms:5000}")`, enabled by `@EnableScheduling`) reads the oldest 50 outbox rows in order, sends each synchronously (`kafka.send(topic, cle, event).get(5, SECONDS)`), and deletes the row **only after broker confirmation** (stopping at the first failure to preserve ordering).
     - See [KAFKA-MS7.md](file:///d:/kraya/projet%20web/backend/ms6-posts/KAFKA-MS7.md) for the full contract with MS7.

6. **Multi-User Visibility, Enriched Metadata & Batch Comment Counts**
   - **Scopes (`PorteePosts`)** on `GET /api/posts?portee=...&statut=...`:
     - `TOUS` (default): All `PUBLIE` posts across all users **plus** the connected user's own `BROUILLON` and `ARCHIVE` posts.
     - `MIENS`: Only the connected user's posts (all statuses).
     - `AUTRES`: Only `PUBLIE` posts written by *other* users.
     - Private `BROUILLON` / `ARCHIVE` posts of other users are **never** exposed (`GET /api/posts/{id}` returns `403 Forbidden` if another user requests a non-published post).
   - **Enriched DTOs (`PostResponse`, `CommentaireResponse`)**:
     - Include `auteurNom`, `auteurPrenom`, `auteurNomComplet`, `auteurRole`, `auteurInitiales`.
     - `PostResponse` also includes `dateModification` and `nombreCommentaires` (computed in a single batch `GROUP BY` query `CommentaireRepository.compterParPosts` to avoid N+1 SQL queries).

7. **Swagger / OpenAPI (`OpenApiConfig`) & Unified Gateway Portal**
   - **What it means**: Interactive API documentation generated automatically from controllers/DTOs.
   - **How it works**:
     - `springdoc-openapi-starter-webmvc-ui` (`3.2.0`) exposes `/v3/api-docs` and `/swagger-ui.html`.
     - `OpenApiConfig` sets `.addServersItem(new Server().url("/"))` (critical so "Try it out" sends requests through `8080` when opened from the Gateway portal rather than calling a raw Eureka IP), plus `bearerAuth` (JWT) and `X-User-Id` security schemes.
     - `api-gateway` exposes `/ms6/v3/api-docs` → `lb://ms6-posts` (`RewritePath`) and adds `ms6-posts` to `springdoc.swagger-ui.urls[5]`.

8. **Spring Boot Actuator & Eureka Health Check**
   - **What it means**: Standard monitoring endpoints so operators and Eureka know the service's real status (DB connectivity, disk, metrics) instead of guessing.
   - **How it works**:
     - `spring-boot-starter-actuator` exposes `/actuator/health` (`show-details=always`), `/actuator/info`, and `/actuator/metrics`.
     - `eureka.client.healthcheck.enabled=true` and `eureka.instance.health-check-url-path=/actuator/health` tie Eureka's `UP`/`DOWN` status to Actuator health.

9. **Root Endpoint, JSON 404 & Quiet SQL Logs**
   - `AccueilController` maps `GET /` to a JSON overview (`service`, `status`, `frontend`, `endpoints`) instead of a 404 Whitelabel page.
   - `GlobalExceptionHandler` handles `NoResourceFoundException` with a structured `ErrorResponse` JSON (`404`) and handles `ApiException` (`400`, `401`, `403`, `404`, `409`), validation, and type-mismatch errors consistently.
   - `spring.jpa.show-sql=false` and `spring.jpa.open-in-view=false` keep logs clean and prevent lazy-loading sessions during view rendering.

10. **Frontend Communauté (`Frontend/guideme-frontend/src/app/ms6-posts`)**
    - `post.service.ts` calls the API Gateway (`http://localhost:8080/api`), `proxy.conf.cjs` proxies `/api/posts/**`, `/api/commentaires/**`, and `/api/utilisateurs/*`, and `auth.interceptor.ts` attaches `Authorization: Bearer <token>`.
    - `communaute/` renders scope tabs (**Fil complet**, **Mes publications**, **Autres membres**), status filters (**Tous**, **Publiés**, **Brouillons**, **Archivés**), search bar, clickable author filter, full author name + role pill + `Vous` badge + relative timestamps + comment count, nested reply threads, and owner-only action buttons.

---

## 2. Project File Map (`backend/ms6-posts`)

| Package / File | Responsibility |
|---|---|
| `Ms6PostsApplication.java` | Entry point with `@SpringBootApplication` and `@EnableFeignClients` |
| `client/Ms1UsersClient.java` | OpenFeign client calling `ms1-users` (`GET /api/utilisateurs/{id}`) |
| `config/CorsConfig.java` | CORS configuration for local Angular (`http://localhost:4200`) |
| `config/KafkaConfig.java` | Declares `ms6.commentaire.events` Kafka topic (`ms6.kafka.enabled` toggleable) |
| `config/OpenApiConfig.java` | OpenAPI metadata, relative `/` server, JWT & `X-User-Id` schemes |
| `controller/AccesUtilisateur.java` | Extracts `X-User-Id` (`401` if missing) and `X-User-Role` from Gateway headers |
| `controller/AccueilController.java` | `GET /` JSON service summary |
| `controller/PostController.java` | REST endpoints under `/api/posts` and `/api/posts/{idPost}/commentaires` |
| `controller/CommentaireController.java` | REST endpoints under `/api/commentaires` |
| `dto/*` | `PostRequest`, `PostUpdateRequest`, `PostResponse`, `StatutRequest`, `CommentaireRequest`, `CommentaireUpdateRequest`, `CommentaireResponse`, `AuteurInfo` |
| `entity/Post.java`, `entity/Commentaire.java` | JPA entities (`posts`, `commentaires` tables) including author snapshot & `dateModification` |
| `enums/StatutPost.java`, `enums/PorteePosts.java` | `BROUILLON \| PUBLIE \| ARCHIVE` and `TOUS \| MIENS \| AUTRES` |
| `exception/*` | `ApiException`, `BadRequestException` (400), `UnauthorizedException` (401), `ForbiddenException` (403), `ResourceNotFoundException` (404), `ConflictException` (409), `GlobalExceptionHandler` |
| `messaging/*` | `EvenementOutbox`, `EvenementOutboxRepository`, `CommentaireEvent`, `CommentaireEventOutbox`, `CommentaireEventProducer` (Transactional Outbox + `@Scheduled` relay) |
| `repository/PostRepository.java`, `CommentaireRepository.java` | Spring Data JPA queries for visibility scopes & batch comment counts |
| `service/AuteurService.java` | OpenFeign author verification, 60s cache, graceful fallback |
| `service/PostService.java`, `CommentaireService.java` | Business logic, ownership enforcement, status transitions, cascade deletes |
| `src/test/...` | `Ms6PostsApplicationTests`, `PostIntegrationTest`, `PostControllerTest`, `PostServiceTest`, `CommentaireServiceTest` + H2 `src/test/resources/application.properties` |

---

## 3. REST Endpoints Reference

All endpoints are reachable through **API Gateway (`http://localhost:8080`)** (recommended) or directly on **`http://localhost:8086`**.

### Posts (`/api/posts`)
| Method | Path | Auth / Header | Description |
|---|---|---|---|
| `GET` | `/api/posts` | Public (`X-User-Id` optional) | List posts. Query params: `statut` (`PUBLIE\|BROUILLON\|ARCHIVE`), `portee` (`TOUS\|MIENS\|AUTRES`), `viewerId` |
| `GET` | `/api/posts/{id}` | Public (`PUBLIE`) / Author | Get single post (`403` if draft/archived and not author) |
| `GET` | `/api/posts/auteur/{idAuteur}` | Public (`PUBLIE`) / Author | Get posts by a specific author |
| `POST` | `/api/posts` | Authenticated (`X-User-Id`) | Create post (`titre`, `contenu`, `imageUrl?`, `statut?`). Author comes from `X-User-Id` |
| `PUT` | `/api/posts/{id}` | Author only (`X-User-Id`) | Update `titre`, `contenu`, `imageUrl` (`409` if `ARCHIVE`) |
| `PATCH` | `/api/posts/{id}/statut` | Author only (`X-User-Id`) | Transition status (`PUBLIE`, `BROUILLON`, `ARCHIVE`) |
| `DELETE` | `/api/posts/{id}` | Author or `ADMIN` | Delete post and all its comments (`204 No Content`) |

### Comments (`/api/posts/{idPost}/commentaires` & `/api/commentaires`)
| Method | Path | Auth / Header | Description |
|---|---|---|---|
| `GET` | `/api/posts/{idPost}/commentaires` | Public (`PUBLIE` post) | List comments on a post ordered by creation date |
| `POST` | `/api/posts/{idPost}/commentaires` | Authenticated (`X-User-Id`) | Add comment or reply (`contenu`, `idCommentaireParent?`), triggers Kafka `COMMENT_ADDED` |
| `GET` | `/api/commentaires/{id}` | Public | Get a single comment |
| `GET` | `/api/commentaires/{id}/reponses` | Public | Get direct replies to a comment |
| `PUT` | `/api/commentaires/{id}` | Author only (`X-User-Id`) | Edit comment content |
| `DELETE` | `/api/commentaires/{id}` | Author or `ADMIN` | Recursively delete comment and all nested replies (`204`) |

### Service & Ops Endpoints
| Method | Path | Description |
|---|---|---|
| `GET` | `/` | JSON service info (`service`, `status`, `frontend`, `endpoints`) |
| `GET` | `/actuator/health` | Spring Boot Actuator health (`status: UP`, DB details) |
| `GET` | `/actuator/info`, `/actuator/metrics` | Application metadata and metrics |
| `GET` | `/v3/api-docs`, `/swagger-ui.html` | OpenAPI JSON spec & interactive Swagger UI (also `/ms6/v3/api-docs` on Gateway) |

---

## 4. Configuration & Prerequisites

### Database (`application.properties`)
Default MySQL configuration (matches team standard):
```properties
spring.datasource.url=jdbc:mysql://localhost:3306/guideme_ms6?createDatabaseIfNotExist=true
spring.datasource.username=${DB_USER:root}
spring.datasource.password=${DB_PASSWORD:}
```
> **Note if your local MySQL runs on port `3308` with password `root`:**  
> Override via environment variables before starting `ms1-users` and `ms6-posts` (no file edits needed):
> ```powershell
> $env:SPRING_DATASOURCE_URL="jdbc:mysql://localhost:3308/guideme_ms6?createDatabaseIfNotExist=true"
> $env:DB_PASSWORD="root"
> ```

### Optional Environment Variables
| Variable | Default | Purpose |
|---|---|---|
| `EUREKA_URL` | `http://localhost:8761/eureka/` | Eureka Server URL |
| `MS1_URL` | *(empty = Eureka discovery)* | Force fixed URL for OpenFeign `ms1-users` client (e.g., `http://localhost:8081`) |
| `KAFKA_BOOTSTRAP_SERVERS` | `localhost:9092` | Kafka broker address |
| `ms6.kafka.enabled` | `true` | Set `false` to disable Kafka producer & topic auto-creation |
| `ms6.cors.allowed-origins` | `http://localhost:4200` | Allowed direct CORS origins |

---

## 5. How to Start Everything (Step-by-Step)

Open separate PowerShell terminals from the repository root:

1. **Start Eureka Server (`8761`)**
   ```powershell
   cd backend/eureka-server
   mvn spring-boot:run
   ```
2. **Start MS1 – Users (`8081`)** *(required for login and resolving real author names/roles)*
   ```powershell
   cd backend/ms1-users
   # If your MySQL is on port 3308 with password root:
   $env:SPRING_DATASOURCE_URL="jdbc:mysql://localhost:3308/guidini?createDatabaseIfNotExist=true"
   $env:DB_PASSWORD="root"
   mvn spring-boot:run
   ```
3. **Start MS6 – Posts (`8086`)**
   ```powershell
   cd backend/ms6-posts
   # If your MySQL is on port 3308 with password root:
   $env:SPRING_DATASOURCE_URL="jdbc:mysql://localhost:3308/guideme_ms6?createDatabaseIfNotExist=true"
   $env:DB_PASSWORD="root"
   mvn spring-boot:run
   ```
4. **Start API Gateway (`8080`)**
   ```powershell
   cd backend/api-gateway
   mvn spring-boot:run
   ```
5. **Start Angular Frontend (`4200`)**
   ```powershell
   cd Frontend/guideme-frontend
   npm start
   ```
6. *(Optional)* **Start Kafka (`9092`)** if you want to observe live `ms6.commentaire.events` messages on a broker (e.g., via Docker/Kafka CLI). MS6 works normally even without Kafka running.

---

## 6. How to Test Everything in Detail

### A. Automated Tests (Zero External Services Required)
Uses an in-memory **H2** database (`src/test/resources/application.properties`), mocks MS1 OpenFeign in unit/integration tests, and tests real JPA, Spring MVC, Swagger, and Actuator:

```powershell
cd backend/ms6-posts
mvn test
```
What the tests verify (`mvn test`):
- `Ms6PostsApplicationTests` (1): Full Spring context boots cleanly, `GET /v3/api-docs` returns `200` with `servers[0].url == "/"` and `/api/posts`, `GET /actuator/health` returns `200` (`UP`).
- `OutboxIntegrationTest` (3): Comment on another user's post writes 1 row to `commentaire_event_outbox` with ISO timestamp; comment on own post writes 0 rows; rolled-back transaction writes 0 rows.
- `CommentaireEventProducerTest` (4): Confirmed Kafka send deletes outbox rows in order; Kafka failure keeps rows and stops to preserve order; `ms6.kafka.enabled=false` is a no-op; serialized JSON matches MS7 contract with ISO string `timestamp`.
- `PostIntegrationTest` (1): Real H2 JPA persistence + `MockMvc` end-to-end flow: User 1 creates public post + private draft → User 2 sees only User 1's public post with resolved author name/role → User 2 gets `403` when trying to edit User 1's post → User 2 comments (`nombreCommentaires` updates to `1`) → User 1 gets `403` trying to delete User 2's comment → `ADMIN` succeeds with `204`.
- `PostControllerTest` (4): `GET /` returns service JSON, `POST /api/posts` returns `401` without `X-User-Id` and `201` with `X-User-Id`, `GET /api/posts?portee=AUTRES` forwards headers/params, `PUT` returns `403` on non-owner.
- `PostServiceTest` (5): OpenFeign author resolution, `401` without auth, `TOUS`/`MIENS`/`AUTRES` visibility rules, ownership + admin moderation.
- `CommentaireServiceTest` (3): Comment creation records event in `CommentaireEventOutbox`, `409 Conflict` when commenting on a draft, `403 Forbidden` on non-owner edit.

To also verify the Gateway & Frontend builds:
```powershell
cd backend/api-gateway; mvn test-compile
cd ../../Frontend/guideme-frontend; npm run build
```

---

### B. Verify Eureka Discovery & Actuator Health
1. Open **http://localhost:8761** in your browser.
   - Under **Instances currently registered with Eureka**, confirm you see:
     - `API-GATEWAY` (`UP`)
     - `MS1-USERS` (`UP`)
     - `MS6-POSTS` (`UP`)
2. Open **http://localhost:8086/actuator/health** (or **http://localhost:8086/**):
   - Should return `{"status":"UP", ...}` with `db` health `UP`.

---

### C. Verify Swagger UI (Direct & Gateway Unified Portal)
1. **Gateway Unified Portal**: Open **http://localhost:8080/swagger-ui.html**.
   - In the top-right **"Select a definition"** dropdown, select **`ms6-posts`** (`/ms6/v3/api-docs`).
   - Expand **`GET /api/posts`** → click **Try it out** → **Execute** → returns `200 OK` through port `8080`.
2. **Direct MS6 Swagger**: Open **http://localhost:8086/swagger-ui.html**.

---

### D. Test Security, Gateway Routing & OpenFeign via PowerShell

1. **Public Read (`200 OK`)** — works without a token:
   ```powershell
   Invoke-RestMethod -Uri "http://localhost:8080/api/posts" -Method Get
   ```

2. **Reject Unauthenticated Write (`401 Unauthorized`)** — both Gateway and direct MS6 block it:
   ```powershell
   # Via Gateway without JWT -> 401
   curl.exe -i -X POST http://localhost:8080/api/posts -H "Content-Type: application/json" -d "{\"titre\":\"Test\",\"contenu\":\"No token\"}"

   # Direct to MS6 without X-User-Id -> 401
   curl.exe -i -X POST http://localhost:8086/api/posts -H "Content-Type: application/json" -d "{\"titre\":\"Test\",\"contenu\":\"No header\"}"
   ```

3. **Authenticated Post Creation + OpenFeign Author Enrichment (`201 Created`)**:
   ```powershell
   # 1. Login on MS1 via Gateway (seeded admin account, or any user created via /register)
   $login = Invoke-RestMethod -Uri "http://localhost:8080/api/auth/login" -Method Post -ContentType "application/json" -Body '{"email":"admin@guidini.tn","motDePasse":"Admin123!"}'
   $headers = @{ Authorization = "Bearer $($login.token)" }

   # 2. Create a published post (note: no idAuteur in body; Gateway injects X-User-Id from JWT, MS6 resolves name/role via OpenFeign)
   $post = Invoke-RestMethod -Uri "http://localhost:8080/api/posts" -Method Post -Headers $headers -ContentType "application/json" -Body '{"titre":"Découverte de Djerba","contenu":"Superbe coucher de soleil !","statut":"PUBLIE"}'
   $post
   ```
   Verify the response contains `auteurNomComplet: "Guidini Admin"`, `auteurRole: "ADMIN"`, `auteurInitiales: "GA"`.

4. **Test OpenFeign Author Verification (`400 Bad Request` on nonexistent user)**:
   ```powershell
   curl.exe -i -X POST http://localhost:8086/api/posts -H "X-User-Id: 999999" -H "Content-Type: application/json" -d "{\"titre\":\"Fake\",\"contenu\":\"Unknown user\"}"
   ```
   With `ms1-users` running, MS6 calls MS1 via OpenFeign, gets `404` from MS1, and returns `400` (`Utilisateur 999999 introuvable dans MS1.`).

5. **Test Ownership Enforcement (`403 Forbidden`)**:
   ```powershell
   curl.exe -i -X PUT "http://localhost:8086/api/posts/$($post.idPost)" -H "X-User-Id: 999" -H "Content-Type: application/json" -d "{\"titre\":\"Hack\",\"contenu\":\"Blocked\"}"
   ```
   Should return `403 Forbidden` (`Action réservée à l'auteur de cette publication.`).

---

### E. Test Kafka Transactional Outbox & MS7 Notifications
1. **With Kafka stopped**:
   - Have User B comment on User A's post (`POST http://localhost:8080/api/posts/{idPost}/commentaires` with User B's JWT).
   - Verify HTTP `201 Created` succeeds immediately and a row remains in MySQL table `commentaire_event_outbox` (`SELECT * FROM commentaire_event_outbox`).
   - Start Kafka (`localhost:9092`): within ~5 seconds, `CommentaireEventProducer` logs `Événement Kafka publié`, deletes the row from `commentaire_event_outbox`, and MS7 delivers the `"Nouveau commentaire"` notification to User A (`GET http://localhost:8080/api/notifications` + real-time SSE bell).
2. **With Kafka running on `localhost:9092`**:
   - Start a console consumer on `ms6.commentaire.events` (optional):
     ```bash
     kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic ms6.commentaire.events --from-beginning
     ```
   - User B comments on User A's post → MS7 persists the notification (`event_id = ms6:commentaire:<id>`) and pushes it via SSE.
   - User A comments on **their own** post → no outbox row and no notification are created.

---

### F. Test End-to-End in the Angular UI (`http://localhost:4200/communaute`)
1. Open **http://localhost:4200/communaute** while logged out:
   - Published posts load via Gateway (`8080`), showing full author name, role badge, relative time, and comment counts.
   - An invitation banner prompts you to log in to publish or comment.
2. Register two accounts on **http://localhost:4200/register** (e.g., User A as **Touriste** and User B as **Guide**).
3. Log in as **User A** on **http://localhost:4200/login**, go to `/communaute`:
   - Create one **Published** post and one **Draft** (`Enregistrer comme brouillon`).
   - Check that User A sees **Vous** badge + `Modifier` / `Archiver` / `Publier` / `Supprimer` buttons on their own posts.
   - Switch between **Fil complet**, **Mes publications**, and **Autres membres** tabs, plus status pills (**Tous**, **Publiés**, **Brouillons**, **Archivés**).
4. Click **Quitter** (logout), then log in as **User B**:
   - Verify User B sees User A's **Published** post with User A's full name and role (`Touriste`), does **not** see User A's private **Draft**, and does **not** see Edit/Delete buttons on User A's post.
   - Have User B create their own post, comment on User A's post, reply to a comment, test the search bar, and click an author's name to filter by that author.
