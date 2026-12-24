import { Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CatalogueStore } from '../admin/catalogue.store';
import { cartesPubliques, typeLabel } from '../visiteur/catalogue-public';

@Component({
  selector: 'app-accueil',
  imports: [FormsModule, RouterLink],
  templateUrl: './accueil.html',
  styleUrl: './accueil.scss',
})
export class Accueil {
  destination = '';
  date = '';
  travelers: number | null = null;

  private readonly router = inject(Router);
  private readonly store = inject(CatalogueStore);
  private readonly cartes = computed(() => cartesPubliques(this.store.produits(), this.store.offres()));

  /** Les 4 produits publiés les plus récents. */
  readonly experiences = computed(() =>
    this.cartes().filter((c) => c.type !== 'OFFRE').sort((a, b) => b.creeLe.localeCompare(a.creeLe)).slice(0, 4),
  );
  readonly typeLabel = typeLabel;

  trust = [
    { label: 'Réservation sécurisée', paths: ['M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z', 'M8.5 12l2.5 2.5L15.5 10'] },
    { label: 'Support 24/7', paths: ['M4 14v-2a8 8 0 0116 0v2', 'M4 13h2.5v5H5a1 1 0 01-1-1zM20 13h-2.5v5H19a1 1 0 001-1z', 'M18 18c0 2-2 3-5 3'] },
    { label: 'Professionnels vérifiés', paths: ['M12 2.5l2.2 1.6 2.7-.2 1 2.5 2.3 1.5-.8 2.6.8 2.6-2.3 1.5-1 2.5-2.7-.2L12 21.5l-2.2-1.6-2.7.2-1-2.5-2.3-1.5.8-2.6-.8-2.6 2.3-1.5 1-2.5 2.7.2z', 'M12 8.5l1.1 2.3 2.5.3-1.8 1.7.5 2.5-2.3-1.2-2.3 1.2.5-2.5-1.8-1.7 2.5-.3z'] },
    { label: 'Expériences authentiques', paths: ['M5 19C4 11 9 5 20 4c0 11-6 16-14 15z', 'M5 19c3-5 6-8 10-10'] },
  ];

  readonly atouts = [
    { icone: '🏕️', titre: 'Camp entre les dunes', description: "Un emplacement calme à Sabria, loin de l’agitation, facilement accessible en voiture normale. Le silence du Sahara à portée de volant." },
    { icone: '🥘', titre: 'Saveurs tunisiennes', description: 'Dîner traditionnel, pain de sable cuit dans les braises et moments partagés autour du feu sous un ciel étoilé exceptionnel.' },
    { icone: '🌅', titre: 'Activités à votre rythme', description: 'Coucher de soleil dans les dunes, quad, dromadaire, excursion 4×4, sandboarding ou simple contemplation — vous choisissez.' },
    { icone: '🛡️', titre: 'Réservation sécurisée', description: 'Réservez via GetYourGuide avec garantie de remboursement, ou directement par WhatsApp pour un programme sur mesure.' },
    { icone: '👨‍👩‍👧', titre: 'Pour tous les voyageurs', description: 'Familles, couples, groupes d’amis ou voyageurs solos. Nous adaptons le programme à chaque profil et chaque budget.' },
    { icone: '📍', titre: 'Équipe locale expérimentée', description: 'Guides, chauffeurs et personnel du camp connaissent le désert depuis des années. Votre sécurité et votre confort sont notre priorité.' },
  ];
  steps = [
    { title: 'Choisissez', text: 'Parcourez des centaines d’activités et de circuits proposés par des professionnels locaux.' },
    { title: 'Réservez', text: 'Réservez en quelques clics avec un paiement 100 % sécurisé et une confirmation immédiate.' },
    { title: 'Vivez l’expérience', text: 'Profitez de moments authentiques avec un guide vérifié et laissez votre avis.' },
  ];

  reviews = [
    { name: 'Sarah M.', from: 'Paris, France', text: 'Une organisation parfaite et un guide passionné à Carthage. Je recommande à 100 % !' },
    { name: 'Karim B.', from: 'Tunis, Tunisie', text: 'J’ai redécouvert mon propre pays grâce aux circuits proposés. Le Sahara était magique.' },
    { name: 'Julia W.', from: 'Berlin, Allemagne', text: 'Réservation simple, prix clairs et support très réactif. Une super expérience.' },
  ];

  email = '';
  subscribed = false;
  subscribe() { if (this.email) this.subscribed = true; }

  search() {
    this.router.navigate(['/catalogue'], {
      queryParams: { q: this.destination.trim() || null, date: this.date || null, voyageurs: this.travelers || null },
    });
  }
}
