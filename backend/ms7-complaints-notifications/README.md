
# MS7 — Notifications d’invitation

MS7 utilise Node.js, Express et KafkaJS. Il consomme `ms4.mission.events`
avec le groupe Kafka `ms7-notifications` et s’enregistre dans Eureka sur le port `8087`.
La table PostgreSQL existante est migrée au démarrage. La clé unique devient
`eventId`, ce qui permet plusieurs notifications pour une même invitation et
préserve leur statut de lecture lors d’une relivraison Kafka.

## Lancement local

Créer la base PostgreSQL `guidini_ms7` et démarrer Kafka, Eureka et MS4.
Kafka doit connaître les topics publiés par MS4 avant le démarrage du consommateur.
Copier `.env.example` vers `.env` et configurer PostgreSQL,
`JWT_SECRET` avec la même valeur que dans MS1, et `KAFKA_BROKERS` au besoin.
Si la Gateway tourne sur une autre machine ou dans un conteneur, définir
`MS7_ADVERTISED_HOST` sur une adresse de MS7 accessible depuis la Gateway.

Depuis ce dossier, avec Node.js 22 ou ultérieur :

```powershell
npm ci
npm start
```

Redémarrer la Gateway pour charger la route MS7. Si elle écoute sur `18080`,
définir `$env:GUIDINI_GATEWAY_URL = 'http://localhost:18080'` avant de lancer
le serveur Angular. Par défaut, Angular relaie ces requêtes vers le port `8080`.

## Utilisation

Se connecter avec un compte guide ou chauffeur MS1, puis ouvrir **Mes invitations**.
Tester l’émission en créant une invitation dans l’API MS4 avec l’identifiant du compte
destinataire. La cloche et la liste se mettent à jour via SSE après persistance.

Les routes exigent un JWT émis par MS1. Le destinataire est dérivé du jeton.

- `GET /api/notifications?page=0` liste les notifications les plus récentes, 50 par page.
- `GET /api/notifications/unread-count` renvoie le nombre total de notifications non lues.
- `GET /api/notifications/stream` reçoit les événements en temps réel.
- `PATCH /api/notifications/{id}/read` marque une notification comme lue.
- `PATCH /api/notifications/read-all` marque toutes les notifications de l’utilisateur comme lues.
- `PATCH /api/notifications/{invitationId}/lecture` reste disponible pour les invitations.

Le consommateur lit aussi `ms4.invitation.creee` pour les invitations déjà en
attente. Vider `KAFKA_LEGACY_TOPIC` permet de retirer cette compatibilité une fois
la migration terminée. Le registre de connexions SSE est en mémoire et prévu pour
une instance MS7. Plusieurs onglets du même utilisateur peuvent se connecter à cette instance.

## Événements de MS2 (produits et offres touristiques)

MS7 consomme aussi `ms2.product.events` (`KAFKA_MS2_TOPIC`) : soumission, publication et refus des produits et des offres
(`PRODUCT_*`, `OFFER_*`). Le prestataire concerné reçoit les publications et refus ; les soumissions vont à chaque
administrateur listé dans `MS7_ADMIN_IDS` (ids MS1, séparés par des virgules). Contrat complet :
`backend/ms2-produit-offreTouristique/KAFKA-MS7.md`.

## Réclamations

Routes sous `/api/reclamations` (Gateway : `http://localhost:8080/api/reclamations`). Toutes exigent le JWT de MS1 :
l'identité (`id`) et le rôle (`role`) sont lus dans le jeton, jamais dans le corps de la requête.

| Méthode | Route | Rôle | Rôle métier |
|---|---|---|---|
| `POST` | `/api/reclamations` | TOURISTE, PRESTATAIRE | Créer une réclamation : `{ "sujet", "description", "categorie" }` |
| `GET` | `/api/reclamations/mes-reclamations?page=0` | connecté | Consulter ses propres réclamations |
| `GET` | `/api/reclamations/{id}` | auteur ou ADMIN | Suivre le statut, avec l'historique des changements |
| `GET` | `/api/reclamations?statut=OUVERTE&page=0` | ADMIN | Consulter toutes les réclamations (filtre facultatif) |
| `PATCH` | `/api/reclamations/{id}/traiter` | ADMIN | Prendre en charge : `OUVERTE → EN_COURS` |
| `PATCH` | `/api/reclamations/{id}/repondre` | ADMIN | Répondre (`{ "reponse" }` obligatoire), statut `EN_COURS` |
| `PATCH` | `/api/reclamations/{id}/resoudre` | ADMIN | Résoudre (`{ "reponse" }` facultatif) : `→ RESOLUE` |
| `PATCH` | `/api/reclamations/{id}/rejeter` | ADMIN | Rejeter (`{ "reponse" }` = motif, obligatoire) : `→ REJETEE` |

- Catégories : `RESERVATION`, `PAIEMENT`, `PRODUIT`, `OFFRE`, `MISSION`, `COMPTE`, `AUTRE` (défaut).
- Statuts : `OUVERTE → EN_COURS → RESOLUE | REJETEE`. Une réclamation résolue ou rejetée est close : toute action
  renvoie `409`. Une réclamation d'un autre utilisateur renvoie `404` (on ne révèle pas son existence).
- Codes : `201` création, `400` données invalides, `401` sans jeton valide, `403` rôle insuffisant.
- Notifications : la création notifie chaque administrateur de `MS7_ADMIN_IDS` (`COMPLAINT_CREATED`) ; chaque
  changement de statut notifie l'auteur (`COMPLAINT_EN_COURS`, `COMPLAINT_RESOLUE`, `COMPLAINT_REJETEE`), en base et en
  temps réel (SSE). Elles apparaissent dans la cloche du front.
- Tables PostgreSQL créées au démarrage : `reclamations` et `reclamations_historique`.
