# ms6-posts (frontend)

Interface du microservice **Publications** (espace communautaire), branchée sur l'API ms6 (`http://localhost:8086/api`).

- `communaute/` : page « Communauté » (`/communaute`) :
  - Portées : **Fil complet** (ses publications + publications publiées des autres membres), **Mes publications** (publiées, brouillons, archivées), **Autres membres** (publications publiées des autres utilisateurs)
  - Filtres par statut (`Tous`, `Publiés`, `Brouillons`, `Archivés`), recherche par texte/auteur et filtre par auteur
  - Affichage du nom complet de l'auteur, de son rôle (`Touriste`, `Prestataire`, `Guide`, `Chauffeur`, `Administrateur`), du badge `Vous`, de l'horodatage relatif et du nombre de commentaires
  - Actions restreintes à l'auteur (et suppression modérée par `ADMIN`), commentaires et réponses imbriquées
- `post.service.ts` : appels HTTP vers ms6 (posts et commentaires) + résolution utilisateur ms1 + `messageErreur()`
- `post.model.ts` : types `Post`, `Commentaire`, `PorteePosts` et requêtes

L'identité est lue depuis la session MS1 (`Session` / JWT) lorsqu'un utilisateur est connecté ; sans connexion, un sélecteur de démonstration (« n° ») permet de tester plusieurs comptes (avec résolution du nom depuis ms1 si disponible).

Pour tester : lancer `ms6-posts` (`backend/ms6-posts` → `.\mvnw spring-boot:run`), `ms1-users` (pour les noms et rôles des auteurs), puis `ng serve` et ouvrir http://localhost:4200/communaute.
