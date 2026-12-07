# MS5 – Recommandation intelligente

Génère des recommandations d'activités et de circuits touristiques et en conserve l'historique.

- Java 17, Spring Boot 4.1.2, base H2, OpenFeign
- Port **8085**

## Lancement

Lancer d'abord MS2 (port 8082), puis, dans ce dossier :

```powershell
./mvnw.cmd spring-boot:run
```

MS1 (port 8081) est facultatif : s'il répond, les préférences et la langue du profil touriste sont prises en compte.
Les adresses se changent avec les variables `MS1_URL` et `MS2_URL`.

- Swagger : http://localhost:8085/swagger-ui/index.html
- Console H2 : http://localhost:8085/h2-console (URL JDBC `jdbc:h2:file:./data/ms5-ai-recommendations`, utilisateur `sa`, sans mot de passe)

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

## Fil personnalisé

| Méthode | URL | Rôle |
|---|---|---|
| GET | `/api/themes` | Liste des intérêts à cocher à l'inscription |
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
- Le thème d'un texte ou d'une activité est reconnu par mots-clés (voir `domain/Theme.java`).

À brancher : MS6 et le frontend doivent envoyer les actions à MS5.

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
