# MS5 – Recommandation intelligente

Génère des recommandations d'activités et de circuits touristiques et en conserve l'historique.

- Java 17, Spring Boot 4.1.2, base H2, OpenFeign
- Port **8095**

## Lancement

Lancer d'abord le serveur Eureka (`backend/eureka-server`, port 8761) et MS2, puis, dans ce dossier :

```powershell
./mvnw.cmd spring-boot:run
```

MS1 (port 8081) est facultatif : s'il répond, les préférences et la langue du profil touriste sont prises en compte.
MS5 s'enregistre dans Eureka sous le nom `ms5-ai-recommendations` et y trouve MS1 et MS2 par leur nom.
Variables facultatives : `EUREKA_URL`, ou `MS1_URL` et `MS2_URL` pour forcer une adresse fixe.
État du service : http://localhost:8095/actuator/health

La lecture du profil dans MS1 exige un token JWT. MS5 recopie vers MS1 l'en-tête `Authorization` reçu
(dans Swagger : bouton **Authorize**, coller le token obtenu sur `/api/auth/login` de MS1).
Sans token, MS5 fonctionne mais ignore le profil MS1.

- Swagger : http://localhost:8095/swagger-ui/index.html
- Console H2 : http://localhost:8095/h2-console (URL JDBC `jdbc:h2:file:./data/ms5-ai-recommendations`, utilisateur `sa`, sans mot de passe)

Tests :

```powershell
./mvnw.cmd test
```

## API

| Méthode | URL | Rôle |
|---|---|---|
| POST | `/api/recommandations` | Générer et enregistrer une recommandation |
| GET | `/api/recommandations?idTouriste=1` | Historique d'un touriste, du plus récent au plus ancien |
| GET | `/api/recommandations/{id}` | Consulter une recommandation |
| DELETE | `/api/recommandations/{id}` | Supprimer une recommandation |

Exemple de demande (seul `idTouriste` est obligatoire) :

```json
{
  "idTouriste": 1,
  "destination": "Douz",
  "categorie": "CIRCUIT",
  "budgetMax": 300,
  "preferences": "désert, aventure",
  "accessiblePMR": false,
  "limite": 5
}
```

Réponses d'erreur : `400` demande invalide, `404` recommandation introuvable, `503` MS2 indisponible.

## CRUD des centres d'intérêt

| Méthode | URL | Rôle | Réponse |
|---|---|---|---|
| POST | `/api/centres-interet` | Créer | `201`, `409` si le code existe |
| GET | `/api/centres-interet` | Lister (liste à cocher à l'inscription) | `200` |
| GET | `/api/centres-interet/{id}` | Consulter | `200`, `404` |
| PUT | `/api/centres-interet/{id}` | Modifier le libellé et les mots-clés | `200`, `404` |
| DELETE | `/api/centres-interet/{id}` | Supprimer, y compris des choix des touristes | `204`, `404` |

```json
{ "code": "SPORT", "libelle": "Sport", "motsCles": ["golf", "tennis"] }
```

Le `code` ne se modifie pas : pour le `PUT`, envoyer seulement `libelle` et `motsCles`.
Sept centres sont créés au démarrage quand la table est vide.

## Fil personnalisé

| Méthode | URL | Rôle |
|---|---|---|
| PUT | `/api/touristes/{id}/interets` | Enregistrer les intérêts choisis |
| GET | `/api/touristes/{id}/interets` | Intérêts choisis et score actuel de chaque thème |
| POST | `/api/touristes/{id}/interactions` | Signaler une recherche, une vue, un j'aime ou un commentaire |
| POST | `/api/touristes/{id}/fil?limite=10` | Générer le fil d'activités (enregistré dans l'historique) |

```json
{ "interets": ["DESERT", "AVENTURE"] }
```

```json
{ "type": "COMMENTAIRE", "texte": "Belle plage et mer claire" }
```

`type` vaut `VUE`, `RECHERCHE`, `JAIME` ou `COMMENTAIRE`. Indiquer au moins `texte`, `idProduit` ou `theme`.
Pour un post de MS6, envoyer son titre et son contenu dans `texte`.

Calcul du fil :

- Sans intérêt ni action : activités tirées au hasard.
- Intérêt choisi : 5 points. Actions : vue 1, recherche 2, j'aime 3, commentaire 4.
- Le poids d'une action est divisé par deux tous les 7 jours.
- Une place sur cinq est réservée à la découverte.
- Sans choix enregistré dans MS5, les préférences du profil MS1 servent d'intérêts.
- Le thème d'un texte ou d'une activité est reconnu par les mots-clés des centres d'intérêt.

Origine des actions :

- Vue : ouverture de la fiche d'une activité.
- Recherche : accueil du touriste, page Produits et questions à l'assistant.
- J'aime : cœur sur une activité ou j'aime sur une publication de la Communauté.
- Commentaire : événement Kafka de MS6 (`ms6.commentaire.events`) ; MS5 lit ensuite la publication avec OpenFeign.
  MS6 n'envoie pas d'événement quand l'auteur commente sa propre publication.

## Moteur de recherche par critères

`POST /api/recommandations` fonctionne ainsi :

Moteur à base de contenu (règles et score), sans modèle entraîné ni service d'IA externe.

1. Seuls les produits **publiés** de MS2 sont examinés.
2. Filtres stricts : catégorie, budget maximum, accessibilité PMR.
3. Score sur 100, calculé sur les seuls critères renseignés :

| Critère | Poids |
|---|---|
| Destination | 40 |
| Centres d'intérêt (proportion de mots trouvés) | 40 |
| Langue du profil | 10 |
| Marge par rapport au budget | 10 |

Chaque résultat indique ses raisons. Sans aucun critère, les scores valent 0 et les produits sont triés par prix.

## Limites actuelles

- Pas d'authentification : `idTouriste` est pris tel quel dans la requête.
- Les centres d'intérêt sont comparés mot à mot (casse et accents ignorés), sans synonymes.

## Notifications d'offres par Kafka (communication asynchrone)

Quand MS2 publie un produit, MS5 prévient les touristes dont les intérêts correspondent.

| Sens | Topic | Contenu |
|---|---|---|
| Reçu de MS2 | `ms2.product.events` | `ProductEvent` de MS2 ; seuls `PRODUCT_PUBLISHED` et `OFFER_PUBLISHED` sont traités |
| Reçu de MS6 | `ms6.commentaire.events` | `COMMENT_ADDED` : les thèmes de la publication gagnent 4 points pour l'auteur du commentaire |
| Émis par MS5 | `ms5.notification.offre` | `idTouriste`, `idProduit`, `titre`, `destination`, `theme`, `message` (JSON, clé = idTouriste) |

Fonctionnement : les thèmes du produit sont déduits des mots-clés des centres d'intérêt (même moteur que le fil),
puis chaque touriste ayant choisi l'un de ces thèmes reçoit **une seule** notification, même s'il est concerné par
plusieurs thèmes. MS7 (notifications) consommera `ms5.notification.offre`.

Configuration : `KAFKA_BOOTSTRAP_SERVERS` (défaut `localhost:9092`). `ms5.kafka.enabled=false` désactive tout Kafka.
Sans broker, MS5 démarre quand même (les API REST fonctionnent). Un broker local : voir `docker-compose.yml` de MS3.

La description et la destination ne sont pas dans l’événement : MS5 les lit chez MS2 par OpenFeign (à défaut, il notifie d’après le titre). Un `eventId` déjà traité est ignoré. La notification indique `typeRessource` (`PRODUCT` ou `OFFER`).

## Notifications en temps réel (SSE)

Un touriste connecté reçoit une notification dès qu'une offre correspond à ses intérêts, sans rafraîchir la page.

| Méthode | URL | Rôle |
|---|---|---|
| GET | `/api/touristes/{idTouriste}/notifications/stream` | Ouvre le flux SSE (`text/event-stream`) |
| POST | `/api/touristes/offres-publiees` | Déclenche les notifications d'un produit publié (corps = événement de MS2) ; même traitement que Kafka, utile pour tester |

Le flux envoie un événement `connecte` à l'ouverture, un événement `notification` (JSON) par offre, et un commentaire
`battement` toutes les 15 s. Il se ferme après 30 min : le navigateur se reconnecte seul (`EventSource`).

Côté Angular : `new EventSource(url)` ne permet pas d'envoyer l'en-tête `Authorization` ; utiliser une
bibliothèque de type `fetch-event-source` ou convenir avec l'équipe d'un jeton transmis autrement.

Test rapide : ouvrir le flux (`curl.exe -N` avec l'en-tête `Authorization`), puis déclencher `POST /api/touristes/offres-publiees`
avec `{"idProduit":9,"titre":"Aventure dans le désert","description":"4x4 au Sahara","categorie":"ACTIVITE","destination":"Douz"}`.
