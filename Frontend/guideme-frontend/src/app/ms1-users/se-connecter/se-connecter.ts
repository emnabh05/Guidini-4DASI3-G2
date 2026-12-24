import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Session } from '../session';

/** La saisie du mot de passe se fait sur la page de connexion Keycloak (thème Guidini), jamais dans Angular. */
@Component({
  selector: 'app-se-connecter',
  imports: [RouterLink],
  templateUrl: './se-connecter.html',
  styleUrl: './se-connecter.scss',
})
export class SeConnecter {
  private readonly router = inject(Router);
  private readonly session = inject(Session);

  readonly points = [
    'Suivez vos réservations et vos paiements',
    'Échangez avec la communauté de voyageurs',
    'Accès dédié aux agences, guides et chauffeurs',
  ];

  constructor() {
    // Déjà connecté (retour de Keycloak ou session SSO) : direction l'espace du rôle.
    const utilisateur = this.session.connecte();
    if (utilisateur) void this.router.navigateByUrl(SeConnecter.espace(utilisateur.role));
  }

  seConnecter() {
    this.session.login('/login');
  }

  static espace(role: string): string {
    return role === 'GUIDE' || role === 'CHAUFFEUR' ? '/professionnel'
      : role === 'PRESTATAIRE' ? '/prestataire' : role === 'ADMIN' ? '/admin'
        : role === 'TOURISTE' ? '/touriste' : '/';
  }
}
