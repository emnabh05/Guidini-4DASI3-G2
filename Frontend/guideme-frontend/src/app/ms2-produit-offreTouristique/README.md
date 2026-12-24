# ms2-produit-offreTouristique (frontend)

Interface du microservice **Produits & Offres touristiques**, reliée à MS2 par la gateway (`api.ts`).

- `accueil/` : page d'accueil (recherche, expériences à la une)
- `sections/` : pages de contenu du menu ; la page *Activities* affiche aussi les activités publiées en cartes
- `visiteur/` : catalogue public (`/catalogue`), fiches produit et offre, bouton Réserver (MS3)
  - `catalogue-recherche.ts` : **recherche côté serveur** (`GET /produits/recherche` et `/offresTouristiques/recherche`) :
    texte, type, thème, prix max, voyageurs, date, difficulté, langue, tri. Résultats paginés (12 par page, « Afficher plus »).
    La liste `/catalogue` ne télécharge donc plus tout le catalogue.
- `admin/` : gestion du catalogue (admin et prestataire) et `catalogue.store.ts`, qui parle à MS2
  - Les **étapes d'un circuit** passent par les routes dédiées : à l'enregistrement d'un circuit existant, le store compare
    les étapes enregistrées et celles du formulaire puis appelle `POST /produits/{id}/etapes`, `PUT /etapes/{id}`,
    `PATCH /etapes/{id}/ordre` et `DELETE /etapes/{id}`. À la création, le circuit et ses étapes partent en un seul `POST`.
