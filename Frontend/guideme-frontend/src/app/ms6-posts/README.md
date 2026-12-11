# ms6-posts (frontend)

Interface du microservice **Publications** (espace communautaire), branchée sur l'API Gateway (`http://localhost:8080/api`, routée vers `ms6-posts` via Eureka).

- `communaute/` : page « Communauté » (`/communaute`) :
  - Portées : **Fil complet** (ses publications + publications publiées des autres membres), **Mes publications** (publiées, brouillons, archivées), **Autres membres** (publications publiées des autres utilisateurs)
  - Filtres par statut (`Tous`, `Publiés`, `Brouillons`, `Archivés`), recherche par texte/auteur et filtre par auteur
  - Affichage du nom complet de l'auteur, de son rôle (`Touriste`, `Prestataire`, `Guide`, `Chauffeur`, `Administrateur`), du badge `Vous`, de l'horodatage relatif et du nombre de commentaires
  - Actions d'écriture (publier, modifier, changer statut, supprimer, commenter) sécurisées par JWT via l'API Gateway (`authInterceptor`) et restreintes à l'auteur (plus suppression modérée par `ADMIN`)
- `post.service.ts` : appels HTTP vers la Gateway (`http://localhost:8080/api/posts`, `/api/commentaires`, `/api/utilisateurs`) + `messageErreur()`
- `post.model.ts` : types `Post`, `Commentaire`, `PorteePosts` et requêtes

Pour tester : lancer `eureka-server`, `ms1-users`, `api-gateway`, `ms6-posts` et `ng serve`, puis ouvrir http://localhost:4200/communaute.
