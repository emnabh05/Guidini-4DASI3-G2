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
`prixMin`, `prixMax`, `dureeMin`, `dureeMax`, `page`, `size`, `sort`.
`q` cherche titre ou destination des produits, et titre des offres.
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
