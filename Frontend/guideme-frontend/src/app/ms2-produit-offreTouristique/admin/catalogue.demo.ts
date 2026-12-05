import { OffreProduit, Produit } from './catalogue.model';

/** Jeu de données de démonstration (reprend les exemples du README MS2). */
const d = (jour: number) => new Date(Date.UTC(2026, 10, jour, 9, 30)).toISOString();

export const PRODUITS_DEMO: Produit[] = [
  {
    idProduit: 1, titre: 'Visite guidée de Carthage', categorie: 'ACTIVITE', sousCategorie: 'Visite culturelle',
    description: 'Découvrez les vestiges de Carthage avec un guide professionnel : thermes d’Antonin, colline de Byrsa et musée national.',
    destination: 'Carthage', adresse: 'Site archéologique de Carthage, Tunis', pointRendezVous: 'Entrée des thermes d’Antonin',
    dureeMinutes: 180, prixAdulte: 40, prixEnfant: 25, capaciteMin: 2, capaciteMax: 30, ageMinimum: 6,
    langues: 'Français, Anglais, Arabe', accessiblePMR: true, niveauDifficulte: 'Facile',
    inclus: 'Guide, billets d’entrée', nonInclus: 'Transport, repas', conditions: 'Annulation gratuite jusqu’à 24 h avant',
    imagePrincipale: '/img/carthage.jpg', statut: 'PUBLIEE', prestataire: 'Tunisia Tours', createdAt: d(10), updatedAt: d(12), etapes: [],
  },
  {
    idProduit: 2, titre: 'Balade à dos de dromadaire au coucher du soleil', categorie: 'ACTIVITE', sousCategorie: 'Désert',
    description: 'Promenade de 2 h dans les dunes de Douz avec un guide local, puis thé à la menthe sous une tente nomade.',
    destination: 'Douz', adresse: 'Zone touristique, Douz, Kébili', pointRendezVous: 'Entrée de la Grande Dune',
    dureeMinutes: 120, prixAdulte: 45, prixEnfant: 25, capaciteMin: 2, capaciteMax: 12, ageMinimum: 6,
    langues: 'Français, Arabe, Anglais', accessiblePMR: false, niveauDifficulte: 'Facile',
    inclus: 'Dromadaire, guide, thé et dattes', nonInclus: 'Transport depuis l’hôtel', equipement: 'Chèche, lunettes de soleil, eau',
    imagePrincipale: '/img/sahara.jpg', statut: 'PUBLIEE', prestataire: 'Sahara Travel', createdAt: d(11), updatedAt: d(11), etapes: [],
  },
  {
    idProduit: 3, titre: 'Excursion à Sidi Bou Saïd', categorie: 'ACTIVITE', sousCategorie: 'Balade',
    description: 'Balade dans le village bleu et blanc, café des Nattes et vue sur le golfe de Tunis.',
    destination: 'Sidi Bou Saïd', adresse: 'Place principale, Sidi Bou Saïd',
    dureeMinutes: 150, prixAdulte: 30, prixEnfant: 15, capaciteMin: 1, capaciteMax: 20,
    langues: 'Français, Anglais', accessiblePMR: false, niveauDifficulte: 'Facile',
    imagePrincipale: '/img/sidi.jpg', statut: 'EN_ATTENTE', prestataire: 'Blue Way Travel', createdAt: d(18), updatedAt: d(18), etapes: [],
  },
  {
    idProduit: 4, titre: 'Randonnée en forêt d’Aïn Draham', categorie: 'ACTIVITE', sousCategorie: 'Randonnée',
    description: 'Randonnée de 10 km dans la forêt de chênes-lièges de Kroumirie.',
    destination: 'Aïn Draham', dureeMinutes: 240, prixAdulte: 35, capaciteMax: 15, ageMinimum: 10,
    langues: 'Français', niveauDifficulte: 'Moyen',
    imagePrincipale: '/img/aindraham.jpg', statut: 'BROUILLON', prestataire: 'Administration Guidini', createdAt: d(19), updatedAt: d(19), etapes: [],
  },
  {
    idProduit: 5, titre: 'Atelier poterie à Nabeul', categorie: 'ACTIVITE', sousCategorie: 'Atelier',
    description: 'Initiation au tour de potier avec un artisan.', destination: 'Nabeul',
    dureeMinutes: 90, prixAdulte: 20, capaciteMax: 8, langues: 'Français, Arabe',
    statut: 'REFUSEE', motifRefus: 'Ajoutez une photo et l’adresse exacte de l’atelier.', prestataire: 'Cap Bon Loisirs',
    createdAt: d(14), updatedAt: d(16), etapes: [],
  },
  {
    idProduit: 6, titre: 'Circuit Sud tunisien – 3 jours', categorie: 'CIRCUIT', sousCategorie: 'Désert',
    description: 'De Tozeur aux oasis de montagne, puis le Chott el-Jérid et Douz.',
    destination: 'Tozeur', lieuDepart: 'Tozeur', lieuArrivee: 'Douz', dureeJours: 3, distanceKm: 320.5, transport: '4x4',
    niveauDifficulte: 'Moyen', prixAdulte: 390, prixEnfant: 250, capaciteMin: 4, capaciteMax: 16, ageMinimum: 8,
    langues: 'Français, Anglais', inclus: 'Hébergement, repas, 4x4 avec chauffeur', nonInclus: 'Boissons, pourboires',
    imagePrincipale: '/img/sahara.jpg', statut: 'PUBLIEE', prestataire: 'Sahara Travel', createdAt: d(9), updatedAt: d(13),
    etapes: [
      { idEtape: 1, numeroJour: 1, ordre: 1, lieu: 'Médina de Tozeur', heureDebut: '09:00', heureFin: '12:00', description: 'Visite de la vieille ville en briques.' },
      { idEtape: 2, numeroJour: 1, ordre: 2, lieu: 'Chebika', heureDebut: '14:00', heureFin: '17:00', distanceKm: 60, description: 'Oasis de montagne et cascade.' },
      { idEtape: 3, numeroJour: 2, ordre: 1, lieu: 'Chott el-Jérid', heureDebut: '06:00', heureFin: '09:00', distanceKm: 90, description: 'Lever de soleil sur le lac salé.' },
      { idEtape: 4, numeroJour: 3, ordre: 1, lieu: 'Douz', heureDebut: '10:00', heureFin: '16:00', distanceKm: 120, description: 'Porte du Sahara, nuit au camp.' },
    ],
  },
  {
    idProduit: 7, titre: 'Circuit culturel : Carthage, Sidi Bou Saïd et Tunis', categorie: 'CIRCUIT', sousCategorie: 'Culture',
    description: 'Un circuit de 3 jours à la découverte des trésors historiques, culturels et architecturaux de Tunis et ses environs.',
    destination: 'Tunis et environs', lieuDepart: 'Tunis', lieuArrivee: 'Tunis', dureeJours: 3, distanceKm: 45, transport: 'Minibus climatisé',
    niveauDifficulte: 'Facile', prixAdulte: 450, prixEnfant: 300, capaciteMin: 10, capaciteMax: 25,
    langues: 'Français, Anglais, Arabe', inclus: 'Transport, guide, billets d’entrée, déjeuner', nonInclus: 'Dépenses personnelles',
    imagePrincipale: '/img/carthage.jpg', statut: 'PUBLIEE', prestataire: 'Heritage Travel', createdAt: d(8), updatedAt: d(12),
    etapes: [
      { idEtape: 5, numeroJour: 1, ordre: 1, lieu: 'Carthage – Site archéologique', heureDebut: '09:00', heureFin: '12:30', distanceKm: 15, description: 'Thermes d’Antonin et musée national.' },
      { idEtape: 6, numeroJour: 2, ordre: 1, lieu: 'Sidi Bou Saïd – Découverte & détente', heureDebut: '09:00', heureFin: '16:00', distanceKm: 20, description: 'Architecture traditionnelle et café des Nattes.' },
      { idEtape: 7, numeroJour: 3, ordre: 1, lieu: 'Tunis – Médina et patrimoine', heureDebut: '09:00', heureFin: '14:00', distanceKm: 10, description: 'Mosquée Zitouna et souk traditionnel.' },
    ],
  },
  {
    idProduit: 8, titre: 'Circuit historique El Jem – Monastir (2 jours)', categorie: 'CIRCUIT', sousCategorie: 'Histoire',
    description: 'L’amphithéâtre d’El Jem puis le ribat de Monastir.', destination: 'El Jem', lieuDepart: 'Sousse', lieuArrivee: 'Monastir',
    dureeJours: 2, transport: 'Minibus', prixAdulte: 210, capaciteMax: 20, langues: 'Français',
    statut: 'EN_ATTENTE', prestataire: 'Heritage Travel', createdAt: d(17), updatedAt: d(17),
    etapes: [
      { idEtape: 8, numeroJour: 1, ordre: 1, lieu: 'Amphithéâtre d’El Jem', heureDebut: '10:00', heureFin: '13:00' },
      { idEtape: 9, numeroJour: 2, ordre: 1, lieu: 'Ribat de Monastir', heureDebut: '09:30', heureFin: '12:00', distanceKm: 65 },
    ],
  },  // ----- Produits de l'agence prestataire de démonstration -----
  {
    idProduit: 9, titre: 'Balade en quad dans les dunes de Douz', categorie: 'ACTIVITE', sousCategorie: 'Désert',
    description: 'Une heure de quad encadrée par un guide sur les dunes de la Grande Porte du Sahara, casque et briefing sécurité inclus.',
    destination: 'Douz', adresse: 'Route de Zaafrane, Douz', dureeMinutes: 60, prixAdulte: 70, prixEnfant: 45,
    capaciteMin: 1, capaciteMax: 10, ageMinimum: 12, langues: 'Français, Arabe', niveauDifficulte: 'Moyen',
    inclus: 'Quad, casque, guide', nonInclus: 'Transport depuis l’hôtel', imagePrincipale: '/img/sahara.jpg',
    statut: 'PUBLIEE', prestataire: 'Agence Tunivoyages', createdAt: d(5), updatedAt: d(7), etapes: [],
  },
  {
    idProduit: 10, titre: 'Visite de la médina de Kairouan', categorie: 'ACTIVITE', sousCategorie: 'Visite culturelle',
    description: 'La Grande Mosquée, les bassins des Aghlabides et les ateliers de tapis avec un guide local.',
    destination: 'Kairouan', dureeMinutes: 210, prixAdulte: 35, prixEnfant: 20, capaciteMax: 25,
    langues: 'Français, Anglais, Arabe', accessiblePMR: true, niveauDifficulte: 'Facile',
    statut: 'EN_ATTENTE', prestataire: 'Agence Tunivoyages', createdAt: d(18), updatedAt: d(19), etapes: [],
  },
  {
    idProduit: 11, titre: 'Plongée découverte à Tabarka', categorie: 'ACTIVITE', sousCategorie: 'Plage & mer',
    description: 'Baptême de plongée parmi les coraux de Tabarka.', destination: 'Tabarka',
    dureeMinutes: 120, prixAdulte: 90, capaciteMax: 6, ageMinimum: 10, langues: 'Français',
    statut: 'REFUSEE', motifRefus: 'Précisez l’encadrement (diplôme du moniteur) et l’équipement fourni.',
    prestataire: 'Agence Tunivoyages', createdAt: d(15), updatedAt: d(17), etapes: [],
  },
  {
    idProduit: 12, titre: 'Circuit Cap Bon – 2 jours', categorie: 'CIRCUIT', sousCategorie: 'Plage & mer',
    description: 'Nabeul, Kélibia et El Haouaria : potiers, forteresse et grottes romaines.',
    destination: 'Cap Bon', lieuDepart: 'Hammamet', lieuArrivee: 'El Haouaria', dureeJours: 2, transport: 'Minibus',
    prixAdulte: 180, capaciteMax: 18, langues: 'Français',
    statut: 'BROUILLON', prestataire: 'Agence Tunivoyages', createdAt: d(19), updatedAt: d(19),
    etapes: [{ idEtape: 10, numeroJour: 1, ordre: 1, lieu: 'Nabeul – ateliers de poterie', heureDebut: '09:00', heureFin: '12:00' }],
  },
];

export const OFFRES_DEMO: OffreProduit[] = [
  {
    idOffre: 1, titre: 'Offre Découverte Tunisie', description: 'Carthage et le Sud tunisien à prix réduit.',
    prixGlobal: 399, dateDebut: '2026-12-01', dateFin: '2027-03-31', inclus: 'Visite guidée, circuit 3 jours',
    statut: 'PUBLIEE', prestataire: 'Tunisia Tours', createdAt: d(12), updatedAt: d(13), produitIds: [1, 6],
  },
  {
    idOffre: 2, titre: 'Pack Sahara week-end', description: 'Balade à dromadaire et nuit au désert.',
    prixGlobal: 420, dateDebut: '2026-12-15', dateFin: '2027-02-28',
    statut: 'EN_ATTENTE', prestataire: 'Sahara Travel', createdAt: d(16), updatedAt: d(16), produitIds: [2, 6],
  },
  {
    idOffre: 3, titre: 'Printemps culturel', description: 'Circuit culturel à Tunis avec visite de Carthage.',
    prixGlobal: 470, dateDebut: '2027-03-01', dateFin: '2027-05-31',
    statut: 'BROUILLON', prestataire: 'Heritage Travel', createdAt: d(19), updatedAt: d(19), produitIds: [7, 1],
  },
  {
    idOffre: 4, titre: 'Week-end aventure à Douz', description: 'Quad et dromadaire au coucher du soleil, prix tout compris.',
    prixGlobal: 99, dateDebut: '2026-12-10', dateFin: '2027-04-30', inclus: 'Quad 1 h, balade à dromadaire, thé',
    statut: 'BROUILLON', prestataire: 'Agence Tunivoyages', createdAt: d(19), updatedAt: d(19), produitIds: [9, 2],
  },
];
