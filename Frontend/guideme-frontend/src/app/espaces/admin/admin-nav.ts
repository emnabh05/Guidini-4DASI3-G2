import { AGENDA_GOOGLE } from '../../ms2-produit-offreTouristique/admin/agenda-google';

export interface LienAdmin { label: string; link: string; externe?: string }
export interface EntreeAdmin extends LienAdmin { paths: string[]; sub?: LienAdmin[] }

/** Menu unique de l'administration (tableau de bord et autres pages) : uniquement des pages qui existent. */
export const NAV_ADMIN: EntreeAdmin[] = [
  { label: 'Tableau de bord', link: '/admin', paths: ['M3 11l9-8 9 8', 'M5 10v11h5v-7h4v7h5V10'] },
  { label: 'Utilisateurs', link: '/admin/utilisateurs', paths: ['M9 11a4 4 0 100-8 4 4 0 000 8', 'M2 21c0-8 14-8 14 0', 'M17 4a4 4 0 010 7', 'M18 15c3 1 4 3 4 6'] },
  {
    label: 'Produits & Activités', link: '/admin/catalogue/activites', paths: ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M4 7.5l8 4.5 8-4.5M12 12v9'],
    sub: [
      { label: 'Activités', link: '/admin/catalogue/activites' },
      { label: 'Circuits', link: '/admin/catalogue/circuits' },
      { label: 'Offres', link: '/admin/catalogue/offres' },
      { label: 'Calendrier', link: '/admin/catalogue/calendrier', externe: AGENDA_GOOGLE },
    ],
  },
  {
    label: 'Recrutement', link: '/admin/missions',
    paths: ['M3 7h18v14H3z', 'M8 7V3h8v4', 'M3 12h18M12 11v3'],
    sub: [
      { label: 'Mes missions', link: '/admin/missions' },
      { label: 'Toutes les missions', link: '/admin/toutes-missions' },
      { label: 'Professional Hub', link: '/admin/hub' },
      { label: 'Offres pro', link: '/admin/offres-pro' },
    ],
  },
  { label: 'Réservations', link: '/admin/reservations', paths: ['M3 5h18v16H3z', 'M3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2M7 18h2M11 18h2'] },
  { label: 'Réclamations', link: '/admin/reclamations', paths: ['M12 3L2 21h20z', 'M12 10v5M12 18h.01'] },
  { label: 'Conflits', link: '/admin/conflits', paths: ['M12 3v18M7 21h10M5 7h14', 'M5 7l-3 7h6zM19 7l-3 7h6z'] },
  { label: 'Mon profil', link: '/admin/profil', paths: ['M12 12a4 4 0 100-8 4 4 0 000 8z', 'M4 21c0-4.500 3.600-7 8-7s8 2.500 8 7'] },
];
