# Guidini — MS2

Backend Spring Boot, Java 17 et H2. API sans DTO : les requêtes et réponses utilisent
les entités. Les champs d'identité, d'audit et de statut fournis lors d'une création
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
| POST | /api/offres/{id}/produits/{idProduit} | Ajout d'un produit à une offre |
| DELETE | /api/offres/{id}/produits/{idProduit} | Retrait du lien, sans supprimer le produit |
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

## Authentification à raccorder

JWT n'est pas encore implémenté. Les routes de gestion renvoient 401 tant qu'aucun
principal authentifié n'est fourni par le serveur. Envoyer un header d'identifiant
ou un jeton non traité ne permet pas de se connecter.

Le contrat provisoire centralisé dans AccesUtilisateur attend un principal dont
le nom est l'identifiant numérique MS1 et les rôles ADMIN ou PRESTATAIRE.
Ce contrat devra être adapté aux claims et rôles réels de MS1 lors du branchement
de Spring Security + JWT. Les contrôleurs ne vérifient pas eux-mêmes de signature JWT.

## Données et tests

H2 utilise le fichier `./data/guidini-ms2`, relatif au répertoire de lancement.
Les tests HTTP utilisent une base H2 en mémoire distincte et simulent le principal
authentifié : ils ne constituent pas des tests de validation JWT.

Les tests couvrent les services, les réponses HTTP, les permissions, la
sérialisation JSON des relations et la suppression persistée des étapes.

## Liaison avec l'application Angular

Démarrer MS2 avec le profil `dev` (dans IntelliJ : *Active profiles* = `dev`), ou :

```
./mvnw spring-boot:run -Dspring-boot.run.profiles=dev
```

Le profil `dev` charge le catalogue de démonstration si la base est vide.

L'authentification relève de MS1 et n'est pas encore disponible : la consultation publique
fonctionne, mais les routes de gestion répondent 401.

À faire pour brancher MS1 : Spring Security + JWT dans MS2, enregistrer le jeton sous
`localStorage.token` à la connexion (Angular l'envoie déjà), puis remplacer `ouvrirEspace` et
`NOMS` dans `ms1-users/session.ts`.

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

`loggers` n'est pas protégé : à restreindre avant toute mise en production.
