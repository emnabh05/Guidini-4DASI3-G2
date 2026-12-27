import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CatalogueStore } from '../admin/catalogue.store';
import { cartesPubliques, typeLabel } from '../visiteur/catalogue-public';
import { AvionTour } from './avion-tour';

@Component({
  selector: 'app-accueil',
  imports: [FormsModule, RouterLink, AvionTour],
  templateUrl: './accueil.html',
  styleUrl: './accueil.scss',
})
export class Accueil {
  destination = '';

  private readonly router = inject(Router);
  private readonly store = inject(CatalogueStore);
  private readonly cartes = computed(() => cartesPubliques(this.store.produits(), this.store.offres()));

  /** Les 4 produits publiés les plus récents. */
  readonly experiences = computed(() =>
    this.cartes().filter((c) => c.type !== 'OFFRE').sort((a, b) => b.creeLe.localeCompare(a.creeLe)).slice(0, 4),
  );
  readonly typeLabel = typeLabel;

  /** Chaque tuile ouvre une rubrique existante du menu. */
  readonly envies = [
    { titre: 'Culture', texte: 'Sites antiques et médinas', image: '/img/amphitheatre-el-jem.jpg', lien: '/experiences', ancre: 'culture' },
    { titre: 'Aventure', texte: 'Quad, dunes et bivouac', image: '/touriste/hero-desert.jpg', lien: '/activities', ancre: 'aventure' },
    { titre: 'Mer & Plage', texte: 'Villages blancs et bleus', image: '/images/sidi-terrasse.jpg', lien: '/experiences', ancre: 'mer-et-plage' },
    { titre: 'Nature', texte: 'Forêts et montagnes', image: '/img/aindraham.jpg', lien: '/activities', ancre: 'nature' },
  ];

  /** Uniquement des services qui existent dans l'application. */
  readonly atouts = [
    { titre: 'Annonces vérifiées', texte: 'Chaque activité, circuit et offre est validé par notre équipe avant d’être publié.', paths: ['M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z', 'M8.5 12l2.5 2.5L15.5 10'] },
    { titre: 'Trajet et météo', texte: 'La carte du trajet et la météo de la destination sont sur la fiche de l’expérience.', paths: ['M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z', 'M12 12a2.5 2.5 0 100-5 2.500 2.500 0 000 5z'] },
    { titre: 'Contact direct', texte: 'Une question ? Écrivez à l’agence depuis la messagerie de votre compte.', paths: ['M21 12a8 8 0 01-8 8H4l2-3a8 8 0 1115-5z', 'M9 12h.01M13 12h.01M17 12h.01'] },
    { titre: 'Suivi en ligne', texte: 'Retrouvez vos réservations, vos paiements et vos réclamations au même endroit.', paths: ['M3 5h18v16H3z', 'M3 10h18M8 3v4M16 3v4', 'M9 15.5l2 2 4-4'] },
  ];

  readonly steps = [
    { title: 'Choisissez', text: 'Parcourez les activités, circuits et offres proposés par des professionnels locaux.' },
    { title: 'Réservez', text: 'Connectez-vous, choisissez le nombre de places et payez en ligne.' },
    { title: 'Partez', text: 'Vivez votre expérience, puis partagez-la avec la communauté.' },
  ];

  search() {
    this.router.navigate(['/catalogue'], { queryParams: { q: this.destination.trim() || null } });
  }
}
