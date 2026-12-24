# Guidini — MS2

Backend Spring Boot, Java 17 et H2. Les routes publiques utilisent des DTO ; les routes de gestion conservent les entites. Les champs d'identité, d'audit et de statut fournis lors d'une création
ou modification ne remplacent pas ceux contrôlés par les services.

## Routes REST

Base locale : `http://localhost:8082`.
Dans le tableau, `{ressource}` vaut `produits` ou `offres`.

| Méthode | Route | Utilisation |
|---|---|---|
| GET | /api/{ressource} | Catalogue publié, public |
| GET | /api/{ressource}/{id} | Détail publié, public |
| GET | /api/{ressource}/mes-publications | Publications de l'utilisateur connecté |
| GET | /api/{ressource}/{id}/gestion | Détail pour le propriétaire ou l'administrateur |
| GET | /api/{ressource}/demandes-publication | Demandes en attente, administrateur |
| POST | /api/{ressource} | Création en brouillon, réponse 201 et Location |
| PUT | /api/{ressource}/{id} | Remplacement des champs éditables |
| POST | /api/{ressource}/{id}/dupliquer | Duplication en brouillon |
| PATCH | /api/{ressource}/{id}/archiver | Archivage |
| POST | /api/{ressource}/{id}/soumettre | Soumission à validation |
| POST | /api/{ressource}/{id}/accepter | Acceptation, administrateur |
| POST | /api/{ressource}/{id}/refuser?motif=... | Refus motivé, administrateur |
| POST | /api/{ressource}/{id}/publier | Publication directe d'une création de l'administrateur |
| GET | /api/produits/recherche?destination=Tunis | Recherche publique |
| GET | /api/produits/categorie/CIRCUIT | Filtre public par catégorie |
| POST | /api/offresTouristiques/{id}/produits/{idProduit} | Ajout d'un produit à une offre |
| DELETE | /api/offresTouristiques/{id}/produits/{idProduit} | Retrait du lien, sans supprimer le produit |
| GET | /api/produits/{idProduit}/etapes | Étapes d'un produit publié |
| POST | /api/produits/{idProduit}/etapes | Ajout d'une étape |
| GET | /api/etapes/{idEtape} | Détail public si le produit est publié, sinon accès contrôlé |
| PUT | /api/etapes/{idEtape} | Modification d'une étape |
| PATCH | /api/etapes/{idEtape}/ordre?numeroJour=1&ordre=2 | Changement de position |
| DELETE | /api/etapes/{idEtape} | Suppression d'une étape, réponse 204 |

Les relations se modifient via leurs routes dédiées. PUT sur un produit ou une offre
modifie ses champs simples, sans remplacer ses étapes ou produits.
Les erreurs sont renvoyées au format ProblemDetail : 400 pour les données invalides,
401 sans authentification, 403 sans autorisation, 404 si absent et 409 si le statut
empêche l'opération.

## Consultation visiteur et touriste

Les GET publics fonctionnent sans identification. MS2 ne verifie aucun jeton et ne cree
aucun compte : l'authentification releve de MS1 / api-gateway. Pour les routes de gestion,
MS2 lit l'identite deja validee en amont dans les en-tetes `X-User-Id` (identifiant MS1)
et `X-User-Role` (`ADMIN` ou `PRESTATAIRE`) et applique seulement ses regles metier.
En attendant la liaison avec MS1, ces en-tetes sont fournis a la main (Postman, tests).

TOURISTE ne peut pas gerer les publications (403). Les routes de gestion sans connexion
retournent 401. Les controles de proprietaire et ADMIN restent appliques.
Les autres endpoints non publics (dont loggers et metriques) exigent ADMIN.

Les listes `/api/produits`, `/api/offresTouristiques` et le filtre categorie conservent leur format
tableau pour Angular. Les details conservent les champs metier, sans `createdBy`,
`validatedBy` ni `motifRefus`, y compris dans les produits inclus dans les offres.

### Recherche paginee

- `GET /api/produits/recherche`
- `GET /api/offresTouristiques/recherche`

Parametres facultatifs combinables : `q`, `destination`, `categorie`, `sousCategorie`,
`prixMin`, `prixMax`, `dureeMin`, `dureeMax`, `difficulte`, `langue`, `voyageurs`, `mots`, `date`,
`page`, `size`, `sort`.
`q` cherche titre ou destination des produits, et titre des offres ; plusieurs termes séparés par `&`
(`q=Tunis & Carthage`) cherchent l'un OU l'autre.
Autres filtres : `difficulte` (Facile, Moyen, Difficile), `langue`, `voyageurs` (capacité maximale suffisante,
>= 1), `mots` (mots-clés séparés par des virgules, cherchés dans le titre ou la sous-catégorie : thèmes du catalogue)
et `date` (offres seulement : la date doit tomber dans la période de validité, format `yyyy-MM-dd`).
Le budget concerne le prix adulte ou le prix global de l'offre.
Les durees sont en minutes (un jour de circuit = 1440 minutes).
Pour une offre, les criteres de produit correspondent a un meme produit inclus.

Pagination : `page=0`, `size=20` par defaut, taille maximale 100.
Tris : `prix,asc`, `createdAt,desc`, `titre,asc` ; produits seulement :
`duree,asc`, `dureeMinutes,asc`, `dureeJours,asc`.
`createdAt` est une date de creation, pas une date de publication.
Intervalles incoherents, pagination invalide et tris inconnus retournent 400.

Exemple : `/api/produits/recherche?destination=Tunis&prixMax=100&size=10&sort=prix,asc`

```json
{"content": [], "page": 0, "size": 10, "totalElements": 0, "totalPages": 0}
```

Une offre publique doit etre PUBLIEE, contenir des produits tous PUBLIEE et etre valide
aujourd'hui (`dateDebut <= aujourd'hui <= dateFin`). Ces controles sont refaits a chaque
consultation, meme si un produit a ete archive apres publication de l'offre.
Une offre future, expiree ou devenue non visible renvoie 404 en detail.

### Perimetre

MS2 expose identifiants, prix, capacites, statuts et dates dans ses details publics.
La capacite n'est pas un stock de places disponibles par date. Aucun paiement ni aucune
reservation ici. Le branchement MS3 et le bouton Angular de reservation restent a realiser
dans leurs perimetres. Aucun fichier MS1 ni route Gateway n'est modifie.

### Postman

Importer `postman/MS2-catalogue.postman_collection.json`. Definir `baseUrl`, un identifiant
publie `produitId`, un identifiant valide `offreId` et, pour les routes de gestion, les en-tetes `X-User-Id` / `X-User-Role`.
La collection verifie les lectures anonymes/connectees, la recherche, les champs publics,
les parametres invalides et le refus des actions de gestion sans identite valide.

## Données et tests

H2 utilise le fichier `./data/guidini-ms2`, relatif au répertoire de lancement.
Les tests HTTP utilisent une base H2 en memoire distincte. Les tests de catalogue
et les tests de gestion simulent l'identite avec les en-tetes `X-User-Id` / `X-User-Role`.

Les tests couvrent les services, les réponses HTTP, les permissions, la
sérialisation JSON des relations et la suppression persistée des étapes.

## Liaison avec l'application Angular

Démarrer MS2 avec le profil `dev` (dans IntelliJ : *Active profiles* = `dev`), ou :

```
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

Le profil `dev` charge le catalogue de démonstration si la base est vide.

Pour les routes protegees, MS2 attend `X-User-Id` et `X-User-Role` (poses par la gateway
une fois la liaison avec MS1 realisee ; le frontend n'envoie plus de JWT a MS2 directement).

## Communication avec MS1 (OpenFeign)

Quand un prestataire crée ou duplique un produit ou une offre, MS2 appelle `ms1-users` (trouvé par Eureka) :
`GET /api/utilisateurs/{id}` puis `GET /api/utilisateurs/{id}/prestataire`.

- 403 si l'utilisateur n'est pas un prestataire actif ou n'a pas d'agence ;
- 503 si MS1 ne répond pas ;
- aucune vérification pour un administrateur.

## Observabilité (Actuator)

- `/actuator/health` : base H2, Eureka, disque et `stockageImages` (indicateur propre à MS2) ;
- `/actuator/info`, `/actuator/metrics`, `/actuator/loggers` ;
- le statut de santé est transmis à Eureka (UP / DOWN). Dans la première minute après le
  démarrage, le service peut apparaître DOWN le temps que le registre se mette à jour.

`loggers` exige le role ADMIN.

---

# Suivi individuel — Semaine 12 (MS2)

Auteure : Maryem Sghiri, équipe 4DASI3-G2. Ce chapitre résume la place de MS2 dans l'architecture :
Eureka, API Gateway et deux scénarios de communication entre microservices (OpenFeign et messagerie asynchrone).

## 1. Eureka (découverte de services)

- Serveur : `backend/eureka-server`, port **8761**, `@EnableEurekaServer`, mode autonome
  (`register-with-eureka=false`, `fetch-registry=false`). Tableau de bord : http://localhost:8761
- MS2 est un client Eureka (`@EnableDiscoveryClient`) sous le nom **`ms2-produit-offre-touristique`**, port 8082 :
  `eureka.client.service-url.defaultZone`, `register-with-eureka=true`, `fetch-registry=true`, `prefer-ip-address=true`.
- Santé publiée dans Eureka : `eureka.client.healthcheck.enabled=true`. `/actuator/health` agrège la base H2,
  le disque, la découverte et le composant propre `stockageImages`. Une instance malade passe DOWN dans le tableau de bord.
- Aucune adresse en dur : MS2 est joint par son nom (`lb://ms2-produit-offre-touristique`) et MS2 joint MS1 par `ms1-users`.
- Plusieurs instances : `./mvnw spring-boot:run "-Dspring-boot.run.arguments=--server.port=8092"`
  (H2 est un fichier : lancer la 2e instance depuis un autre dossier ou avec `--spring.datasource.url=jdbc:h2:file:./data/guidini-ms2-bis`).

## 2. API Gateway

- Projet `backend/api-gateway` (Spring Cloud Gateway WebFlux), port **8080**, enregistré dans Eureka.
  Point d'entrée unique d'Angular : toutes les routes passent par `http://localhost:8080`.
- Route MS2 (dynamique, `lb://`) :

| Id | URI | Chemins |
|---|---|---|
| ms2-produits-offres-touristiques | `lb://ms2-produit-offre-touristique` | `/api/produits/**`, `/api/offresTouristiques/**`, `/api/etapes/**`, `/api/images/**`, `/images/**` |

- Load balancing : Spring Cloud LoadBalancer, algorithme par défaut **Round Robin** (appliqué aussi à MS2, comme aux autres services).
  Les logs `org.springframework.cloud.loadbalancer=DEBUG` montrent l'instance choisie à chaque requête.
- Sécurité centralisée : la Gateway valide le JWT émis par MS1, supprime les en-têtes d'identité du client puis ajoute
  `X-User-Id` et `X-User-Role`. 401 sans jeton valide, 403 sans le bon rôle. Le catalogue public (GET) reste ouvert.
  MS2 applique ensuite ses règles métier (propriétaire, administrateur).
- Confiance interne : si `GATEWAY_INTERNAL_SECRET` (Gateway) et `guidini.gateway.secret` (MS2) ont la même valeur,
  MS2 ignore `X-User-Id` / `X-User-Role` pour toute requête qui ne vient pas de la Gateway.
- Documentation : portail Swagger unifié http://localhost:8080/swagger-ui.html (MS2 : `/ms2/v3/api-docs`).
- Tests : collection Postman `api-gateway/postman/Atelier-API-Gateway.postman_collection.json` (une requête par service via la Gateway)
  et `postman/MS2-catalogue.postman_collection.json`.

## 3. Scénario 1 — communication synchrone : OpenFeign (MS2 → MS1)

**Cas d'usage** : un prestataire crée ou duplique un produit ou une offre. MS2 doit s'assurer que ce prestataire existe,
est actif et possède une agence. MS2 ne gère pas les comptes : MS1 en est propriétaire.

```
Angular → Gateway (JWT valide → X-User-Id) → MS2 → [OpenFeign, nom Eureka ms1-users] → MS1
```

1. Le prestataire envoie `POST /api/produits` (ou `/api/offresTouristiques`) avec son jeton.
2. MS2 lit `X-User-Id` et appelle `Ms1Client` : `GET /api/utilisateurs/{id}` puis `GET /api/utilisateurs/{id}/prestataire`.
3. Résultat : création en BROUILLON, ou **403** (prestataire inactif ou sans agence), ou **503** (MS1 injoignable).
   Délais courts : connexion 2 s, lecture 3 s (`spring.cloud.openfeign.client.config.ms1-users`).
4. Aucune vérification pour un administrateur.

Code : `client/Ms1Client.java` (`@FeignClient(name = "ms1-users")`), `service/VerificationAgence.java`.

## 4. Scénario 2 — communication asynchrone : messagerie (MS2 → MS7)

**Cas d'usage** : notifier les administrateurs d'une soumission, et le prestataire d'une publication ou d'un refus.

> Le scénario de messagerie utilise **Apache Kafka** (choix validé), le broker déjà partagé par MS4 et MS7 :
> producteur, topic, consommateur, avec un seul broker pour toute l'équipe.

```
MS2 (changement de statut + table outbox, même transaction)
   → publication toutes les 5 s → topic Kafka ms2.product.events → MS7 (KafkaJS)
   → notification enregistrée dans PostgreSQL (lu / non lu) → SSE vers Angular
```

- 6 événements : `PRODUCT_SUBMITTED`, `PRODUCT_PUBLISHED`, `PRODUCT_REFUSED`, `OFFER_SUBMITTED`, `OFFER_PUBLISHED`, `OFFER_REFUSED`.
- Transactional Outbox : un événement n'est jamais perdu si Kafka est arrêté ; il part au retour du broker.
- MS2 ne stocke aucune notification. Contrat détaillé : [KAFKA-MS7.md](KAFKA-MS7.md).

Test rapide : démarrer Kafka, Eureka, MS1, MS2, MS7 et la Gateway ; en tant que prestataire `POST /api/produits/{id}/soumettre` ;
une notification « Nouvelle demande de validation » apparaît chez l'administrateur. Puis `POST /api/produits/{id}/accepter`
en administrateur : le prestataire reçoit « Produit publié avec succès ».

## 5. Captures à joindre

Les images ne sont pas versionnées : les ajouter dans `docs/captures/` puis les référencer ici.

- [ ] Tableau de bord Eureka (MS1 à MS7, Gateway) et deux instances de MS2.
- [ ] `/actuator/health` UP puis DOWN (composant `stockageImages`).
- [ ] Portail Swagger unifié.
- [ ] Logs de la Gateway : Round Robin.
- [ ] Postman : scénario OpenFeign (403 sans agence) et notification reçue (scénario Kafka).
