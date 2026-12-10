
# MS4 — Missions et offres de prestation

Ce microservice Spring Boot utilise Java 17, Spring Data JPA et H2.

## Structure des packages

| Package | Rôle |
| --- | --- |
| `domain` | Entités JPA et statuts. |
| `exception` | Exceptions métier et gestion des erreurs. |
| `repository` | Accès aux données avec Spring Data JPA. |
| `service` | Règles métier des missions, offres et invitations. |
| `web.controller` | Points d’entrée de l’API REST. |

 Les contrôleurs utilisent des DTO dans `web.dto` pour les requêtes et les réponses.

| Entité | Rôle |
| --- | --- |
| `Mission` | Un recruteur indique le lieu, les dates, la langue, le type de professionnel et le nombre de places. |
| `OffrePrestation` | Un guide ou un chauffeur publie ses services, son tarif, sa localisation, sa langue et sa période de disponibilité. |
| `Invitation` | Un professionnel peut refuser la mission ou accepter en proposant son tarif. Le recruteur peut ensuite retenir cette réponse. |

Chaque invitation référence une mission. Les offres sont consultables indépendamment des missions. Les identifiants des comptes MS1 sont stockés comme valeurs numériques. La boîte de réception locale expose les invitations en complément des notifications MS7.

## Lancement local

Démarre le serveur Eureka depuis `backend/eureka-server`, avec un JDK 17 configuré sous Windows :

```powershell
.\mvnw.cmd spring-boot:run
```

Dans un autre terminal, lance MS4 depuis `backend/ms4-missions-offers` :

```powershell
.\mvnw.cmd spring-boot:run
```

L’application écoute sur le port `8084`. Hibernate crée les tables au démarrage. H2 conserve les données dans `data/ms4-missions-offers.mv.db`, relatif au dossier de lancement.

Vérifie que `MS4-MISSIONS-OFFERS` apparaît dans le [tableau de bord Eureka](http://localhost:8761/) ou dans le [registre REST](http://localhost:8761/eureka/apps/MS4-MISSIONS-OFFERS). La variable `EUREKA_SERVER_URL` permet d’utiliser un autre serveur Eureka.

## Observabilité

- [Santé](http://localhost:8084/actuator/health) — statut global et état des composants, dont H2.
- [Informations](http://localhost:8084/actuator/info) — nom et description du service.
- [Métriques](http://localhost:8084/actuator/metrics) — liste des métriques disponibles.

Le client Eureka transmet l’état de santé Actuator au registre. Le lien de l’instance dans le tableau de bord ouvre `/actuator/info`.

## API REST

Les missions, offres et invitations exigent un JWT de MS1, directement ou via
la Gateway. L’agence gère ses propres missions et invitations, les guides et
chauffeurs gèrent leurs offres et répondent à leurs invitations. Les identifiants
de création viennent du jeton. Le catalogue des offres professionnelles publiées
est consultable par les agences via `/api/offres`.

Démarrer MS1, Eureka et la Gateway pour utiliser les écrans de recrutement.

### Événement Kafka

La création manuelle ou automatique d’une invitation enregistre un événement
dans H2 dans la même transaction que l’invitation. MS4 le publie sur le topic
`ms4.mission.events` dès que Kafka est disponible, puis retire l’événement
de la table après confirmation du broker. Configure l’adresse du broker avec
`KAFKA_BOOTSTRAP_SERVERS` (par défaut `localhost:9092`).

Le contrat JSON v1 contient `eventId`, `eventType`, `schemaVersion`, `source`,
`missionId`, `invitationId`, `senderId`, `recipientId`, `missionTitle`,
`proposedPrice`, `missionStatus` et `timestamp`. La clé Kafka est `missionId`.
La livraison est au moins une fois et MS7 déduplique par `eventId`. Les réponses,
la sélection, la non-sélection définitive, l’annulation et la clôture publient
aussi des événements. Une mission ne peut être modifiée qu’avant la première
invitation, donc aucun professionnel invité ne reçoit d’événement de modification.
Les invitations encore en attente dans l’ancienne outbox sont publiées sur
`ms4.invitation.creee` pour préserver les données déjà enregistrées.

La Gateway relaie `/api/missions` et `/api/invitations`, ainsi que leurs
sous-routes, vers `ms4-missions-offers` via Eureka. Avec la Gateway sur son
port par défaut, vérifie le routage sur [les missions](http://localhost:8080/api/missions)
et [les invitations](http://localhost:8080/api/invitations).

Pour rechercher des guides et des chauffeurs disponibles, appelle
`GET /api/professionnels` sur MS4, avec les filtres facultatifs `type` et
`langue`. MS4 transmet la recherche à MS1 avec OpenFeign, en résolvant
`ms1-users` via Eureka. Exemple : `GET /api/professionnels?type=guide&langue=français`.

Après le démarrage de MS4, ouvre [Swagger UI](http://localhost:8084/swagger-ui.html). Déplie une route, clique sur **Try it out**, renseigne les paramètres ou le corps JSON, puis clique sur **Execute**. Les exemples ci-dessous permettent de tester le parcours de recrutement.

| Ressource | Créer | Lister | Consulter, modifier ou supprimer |
| --- | --- | --- | --- |
| Missions | `POST /api/missions` | `GET /api/missions` | `GET`, `PUT` ou `DELETE /api/missions/{id}` |
| Offres | `POST /api/offres` | `GET /api/offres` | `GET`, `PUT` ou `DELETE /api/offres/{id}` |
| Invitations | `POST /api/invitations?missionId=1` | `GET /api/invitations` | `GET`, `PUT` ou `DELETE /api/invitations/{id}` |

### Parcours de recrutement

1. Créer un brouillon avec `POST /api/missions`. Exemple de corps JSON.

   ```json
   {"titre":"Visite guidée","description":"Accompagner un groupe","lieu":"Carthage","dateDebut":"2026-12-01","dateFin":"2026-12-02","langue":"français","typePrestation":"GUIDE","nombreProfessionnels":1}
   ```

2. Publier la mission avec `POST /api/missions/{id}/publier`. Une mission ouverte reste modifiable jusqu’à la première invitation.
3. Publier une offre avec `POST /api/offres`. Exemple de corps JSON.

   ```json
   {"prestataireId":2,"services":"Visites guidées","tarifPropose":120,"localisation":"Carthage","langue":"français","typePrestation":"GUIDE","disponibleDu":"2026-12-01","disponibleAu":"2026-12-15"}
   ```

4. Inviter directement avec `POST /api/invitations?missionId=1` et le JSON `{"prestataireId":2,"message":"Disponible ?"}`, ou utiliser `POST /api/invitations/automatiques?missionId=1`. La recherche porte sur les offres publiées avec une localisation et une langue identiques à la casse près, le même type et une disponibilité couvrant toute la mission.
5. Consulter les invitations du professionnel avec `GET /api/invitations/notifications?professionnelId=2`. Répondre avec `POST /api/invitations/{id}/reponse` et le JSON `{"statut":"ACCEPTEE","tarifPropose":145}` ou `{"statut":"REFUSEE"}`.
6. Comparer les réponses avec `GET /api/invitations?missionId=1` et retenir une réponse avec `POST /api/invitations/{id}/selection`. La mission passe à `ATTRIBUEE` quand toutes les places sont pourvues.
7. Suivre la mission avec `GET /api/missions/{id}`. Les actions `POST /api/missions/{id}/terminer` et `POST /api/missions/{id}/annuler` permettent de clore une mission.

Les types de prestation acceptés sont `GUIDE` et `CHAUFFEUR`.
