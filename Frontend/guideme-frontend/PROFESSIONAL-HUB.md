# Professional Hub

Depuis la racine du dépôt, démarrer la pile avec `docker compose up -d --build`.
Si les services tournent déjà, utiliser `docker compose up -d --build --no-deps frontend`.
Ouvrir http://localhost:4200/prestataire/hub avec un compte prestataire actif.

## Intégration

- La route Angular et la barre prestataire ouvrent GestionMissions en mode Hub.
- ApiMs4 charge une fois l’annuaire public existant GET /api/professionnels (MS1, actifs disponibles).
  Le Hub associe ces profils aux offres publiées GET /api/offres par identifiant et métier.
  Les profils sans offre restent consultables sans marqueur.
- Chaque point représente une localité, son compteur dénombre les professionnels distincts dans cette zone.
  Les filtres de date et de mission vérifient les périodes publiées et le planning MS4.
  GET /api/missions/planning/occupes?debut=AAAA-MM-JJ&fin=AAAA-MM-JJ renvoie les identifiants indisponibles aux agences.
  Les professionnels gèrent leurs absences privées dans /professionnel/planning.
  Une sélection définitive ou une absence clôture les invitations concurrentes et déclenche PLANNING_CONFLICT dans MS7.
- Le dialogue d’offre de GestionMissions vérifie les missions compatibles et réutilise les invitations de MS4.
  Le tarif de la mission est celui de l’invitation initiale. Si ce tarif manque, le professionnel peut proposer le premier montant.
- Les tables H2 indisponibilites et planning_verrous sont créées au démarrage de MS4.
  Aucune nouvelle variable d’environnement ou clé API.
  Les photos, avis et véhicules ne sont pas fournis par cet annuaire.

## Cartographie

MapLibre GL JS 5 est chargé à la demande. WebGL et une connexion HTTPS vers
[OpenFreeMap](https://openfreemap.org/) sont nécessaires au fond Liberty.
Les requêtes de tuiles indiquent les zones consultées au fournisseur.
Les profils et leur rapprochement avec les villes restent dans le navigateur.

Le fichier public/zones-tn.json est un extrait transformé du
[fichier Tunisie de GeoNames](https://download.geonames.org/export/dump/TN.zip)
sous [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
Les clés sont des noms normalisés de localités peuplées, de gouvernorats et des zones
de Carthage et Djerba. Les valeurs sont des couples longitude, latitude.
Les homonymes et alias peuvent être ambigus. Vérifier la localité dans la fiche avant invitation.
Les libellés sans correspondance ne sont pas géolocalisés.

## Vérification

Dans ce dossier, utiliser `npm ci` puis `npm test -- --watch=false --include="src/app/ms4-missions-offers/**/*.spec.ts"`.
Pour la recette avec deux comptes, choisir une ville et un métier, ouvrir une offre,
sélectionner une mission publiée de mêmes lieu, métier et langue dont les dates sont couvertes,
puis vérifier la réception dans Mes invitations et l’absence de la mission dans une deuxième tentative.
