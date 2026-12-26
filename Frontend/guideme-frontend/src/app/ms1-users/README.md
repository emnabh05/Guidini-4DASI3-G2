# ms1-users (frontend)

Interface du microservice **Utilisateurs** : authentification et comptes.

- `se-connecter/` : page de connexion (la saisie du mot de passe reste sur Keycloak)
- `robot-mascot/` : mascotte 3D (Three.js) : `robot-etats.ts` (enchaînement des états), `robot-modele.ts` (robot articulé et ses animations), `robot-scene.ts` (rendu, regard, visée des boutons)
- `signup/` : inscription (touriste ou prestataire)
- `session.ts` : gestion de session et déconnexion (à brancher sur l'API d'authentification)
- `auth-layout.scss` : style commun des pages d'authentification

À venir : profil, gestion des utilisateurs (admin).
