# MS6 – Publications & Commentaires (`ms6-posts`)

Microservice de l'espace communautaire de **Guidini** (port `8086`), enregistré dans **Eureka** (`8761`), exposé via l'**API Gateway** (`8080`) et consommé par le frontend Angular (`/communaute`, port `4200`).

---

## Ce qui a été implémenté

### 1. API Gateway & Sécurité (`backend/api-gateway`)
- **Routage dynamique via Eureka** (`application.properties`, route `ms6-posts`) :
  - `/api/posts/**` et `/api/commentaires/**` → `lb://ms6-posts`
- **Règles d'accès centralisées** (`SecurityConfig.java`) :
  - `GET /api/posts`, `GET /api/posts/**`, `GET /api/commentaires/**` : **publics** (`permitAll`) pour permettre la lecture du fil communautaire.
  - `POST`, `PUT`, `PATCH`, `DELETE` sur `/api/posts/**` et `/api/commentaires/**` : **authentifiés** (`authenticated()`). `IdentityHeadersWebFilter` valide le JWT MS1 et injecte les en-têtes de confiance `X-User-Id` et `X-User-Role` vers `ms6-posts`.

### 2. Backend `ms6-posts` (`backend/ms6-posts`)
- **Résolution des auteurs auprès de `ms1-users`** (`AuteurService`, `AuteurInfo`) :
  - Appel de `GET /api/utilisateurs/{id}` sur `ms1.url` (défaut `http://localhost:8081`, repli `http://localhost:8080`) avec cache en mémoire de 60 s et repli sur les métadonnées locales si `ms1-users` est indisponible.
  - Les réponses `PostResponse` et `CommentaireResponse` incluent désormais : `auteurNom`, `auteurPrenom`, `auteurNomComplet`, `auteurRole`, `auteurInitiales`, ainsi que `dateModification` et `nombreCommentaires` sur les posts.
- **Visibilité multi-utilisateurs & Portées** (`PorteePosts`, `PostRepository`, `PostService`) :
  - `portee=TOUS` (défaut) : toutes les publications `PUBLIE` de tous les membres + les publications (`PUBLIE`, `BROUILLON`, `ARCHIVE`) de l'utilisateur courant (`viewerId`).
  - `portee=MIENS` : uniquement les publications de l'utilisateur courant (tous statuts).
  - `portee=AUTRES` : uniquement les publications `PUBLIE` des autres utilisateurs.
  - Les `BROUILLON` et `ARCHIVE` des autres membres ne sont jamais exposés.
- **Contrôle de propriété & Modération** (`ForbiddenException`, `PostController`, `CommentaireController`) :
  - À la création (`POST /api/posts` et `POST /api/posts/{idPost}/commentaires`), si `X-User-Id` est fourni par la Gateway, il prévaut pour empêcher l'usurpation d'auteur.
  - `PUT`, `PATCH /statut` et `DELETE` vérifient que le demandeur (`X-User-Id`) est bien l'auteur (`403 Forbidden` sinon), avec possibilité pour le rôle `ADMIN` de supprimer un contenu à des fins de modération.
- **Accueil & 404 JSON** (`AccueilController`, `GlobalExceptionHandler`) :
  - `GET /` retourne un résumé JSON (`service`, `status`, `frontend`, `endpoints`).
  - Les routes inconnues renvoient un `ErrorResponse` JSON `404` au lieu de la page Whitelabel.

### 3. Frontend Angular (`Frontend/guideme-frontend`)
- **Passerelle & Authentification** :
  - `post.service.ts` pointe vers l'API Gateway (`http://localhost:8080/api`).
  - `proxy.conf.cjs` proxifie `/api/posts/**`, `/api/commentaires/**` et `/api/utilisateurs/*` vers `http://localhost:8080`.
  - `auth.interceptor.ts` ajoute automatiquement `Authorization: Bearer <token>` aux appels `/api/posts/**` et `/api/commentaires/**`.
  - `session.ts` et `se-connecter.ts` conservent le profil connecté (`id`, `role`, `nom`, `prenom`, `email`).
- **Page Communauté (`/communaute`)** :
  - Onglets de portée (**Fil complet**, **Mes publications**, **Autres membres**), filtres par statut (**Tous**, **Publiés**, **Brouillons**, **Archivés**), barre de recherche (titre, contenu, auteur, rôle) et filtre par auteur en cliquant sur son nom.
  - Affichage du nom complet, rôle (`Touriste`, `Prestataire`, `Guide`, `Chauffeur`, `Administrateur`), initiales, badge `Vous`, date relative, mention `Modifié` et compteur de commentaires avant ouverture.
  - Boutons Modifier / Publier / Archiver / Republier / Supprimer affichés uniquement pour le propriétaire (et Supprimer pour `ADMIN`).

---

## Prérequis & Base de données

`application.properties` utilise par défaut :
- `spring.datasource.url=jdbc:mysql://localhost:3306/guideme_ms6?createDatabaseIfNotExist=true`
- `spring.datasource.username=${DB_USER:root}`
- `spring.datasource.password=${DB_PASSWORD:}`

> **Astuce si votre MySQL actif tourne sur un autre port (ex: `3308` avec mot de passe `root`) :**
> Définissez `SPRING_DATASOURCE_URL` et `DB_PASSWORD` avant de lancer `ms1-users` et `ms6-posts` :
> ```powershell
> $env:SPRING_DATASOURCE_URL="jdbc:mysql://localhost:3308/guideme_ms6?createDatabaseIfNotExist=true"
> $env:DB_PASSWORD="root"
> ```

---

## Lancement complet (ordre recommandé)

Ouvrir un terminal par service depuis la racine du dépôt :

1. **Eureka Server (`8761`)**
   ```powershell
   cd backend/eureka-server
   mvn spring-boot:run
   ```
2. **MS1 – Utilisateurs (`8081`)**
   ```powershell
   cd backend/ms1-users
   # Si MySQL est sur 3308 avec mot de passe root :
   $env:SPRING_DATASOURCE_URL="jdbc:mysql://localhost:3308/guidini?createDatabaseIfNotExist=true"
   $env:DB_PASSWORD="root"
   mvn spring-boot:run
   ```
3. **MS6 – Publications (`8086`)**
   ```powershell
   cd backend/ms6-posts
   # Si MySQL est sur 3308 avec mot de passe root :
   $env:SPRING_DATASOURCE_URL="jdbc:mysql://localhost:3308/guideme_ms6?createDatabaseIfNotExist=true"
   $env:DB_PASSWORD="root"
   mvn spring-boot:run
   ```
4. **API Gateway (`8080`)**
   ```powershell
   cd backend/api-gateway
   mvn spring-boot:run
   ```
5. **Frontend Angular (`4200`)**
   ```powershell
   cd Frontend/guideme-frontend
   npm start
   ```

---

## Comment tester

### 1. Vérifier Eureka & la Gateway
1. Ouvrir **http://localhost:8761** : vérifier que `API-GATEWAY`, `MS1-USERS` et `MS6-POSTS` sont bien enregistrés avec le statut **UP**.
2. Ouvrir **http://localhost:8080/api/posts** : la Gateway doit répondre `200 OK` (liste JSON des publications publiées) au lieu d'une 404.

### 2. Tests automatisés (sans base de données)
- **Tests unitaires et MockMvc de `ms6-posts`** :
  ```powershell
  cd backend/ms6-posts
  ./mvnw test "-Dtest=PostServiceTest,PostControllerTest"
  ```
- **Compilation de l'API Gateway** :
  ```powershell
  cd backend/api-gateway
  mvn test-compile
  ```
- **Build du Frontend Angular** :
  ```powershell
  cd Frontend/guideme-frontend
  npm run build
  ```

### 3. Test API via la Gateway (`8080`) avec PowerShell / `curl`
1. **Lecture publique (sans token → `200 OK`, uniquement les posts `PUBLIE`)** :
   ```powershell
   Invoke-RestMethod -Uri "http://localhost:8080/api/posts" -Method Get
   ```
2. **Écriture sans token (doit être refusée → `401 Unauthorized`)** :
   ```powershell
   curl.exe -i -X POST http://localhost:8080/api/posts -H "Content-Type: application/json" -d "{\"idAuteur\":1,\"titre\":\"Test\",\"contenu\":\"Sans token\"}"
   ```
3. **Connexion MS1 + Publication authentifiée via Gateway (`201 Created`)** :
   ```powershell
   $login = Invoke-RestMethod -Uri "http://localhost:8080/api/auth/login" -Method Post -ContentType "application/json" -Body '{"email":"admin@guidini.tn","motDePasse":"Admin123!"}'
   $headers = @{ Authorization = "Bearer $($login.token)" }
   Invoke-RestMethod -Uri "http://localhost:8080/api/posts" -Method Post -Headers $headers -ContentType "application/json" -Body (@{ idAuteur = $login.idUtilisateur; titre = "Bienvenue sur Guidini"; contenu = "Premier post via la Gateway !"; statut = "PUBLIE" } | ConvertTo-Json)
   ```

### 4. Test complet dans l'interface Web (`http://localhost:4200/communaute`)
1. Ouvrir **http://localhost:4200/communaute** sans être connecté : les publications `PUBLIE` sont visibles avec le nom complet, le rôle et le nombre de commentaires, et un encart invite à se connecter pour publier/commenter.
2. Créer deux comptes sur **http://localhost:4200/register** (par ex. un **Touriste** et un **Guide** ou utiliser `admin@guidini.tn` / `Admin123!`), puis se connecter sur **http://localhost:4200/login**.
3. Avec le **compte A** sur `/communaute` :
   - Publier un post public et enregistrer un post en **Brouillon**.
   - Vérifier que votre nom, votre rôle et le badge **Vous** s'affichent, ainsi que les boutons **Modifier**, **Archiver**, **Supprimer**.
4. Se déconnecter (**Quitter**) puis se connecter avec le **compte B** :
   - Dans **Fil complet**, vérifier que le post `PUBLIE` du compte A apparaît avec le **nom et rôle du compte A**, **sans** son brouillon privé et **sans** boutons de modification/suppression.
   - Publier un post avec le compte B, commenter le post du compte A, puis tester les onglets **Mes publications** et **Autres membres**, la recherche, et le clic sur le nom d'un auteur pour filtrer ses posts.
