import { Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { RobotMascot } from '../robot-mascot/robot-mascot.component';
import { RobotDemande, RobotEtat } from '../robot-mascot/robot-etats';
import { Session } from '../session';

/** La saisie du mot de passe se fait sur la page de connexion Keycloak (thème Guidini), jamais dans Angular. */
@Component({
  selector: 'app-se-connecter',
  imports: [RouterLink, RobotMascot],
  templateUrl: './se-connecter.html',
  styleUrl: './se-connecter.scss',
  // Retour arrière depuis Keycloak : le navigateur réaffiche la page telle quelle, on la remet à zéro.
  host: { '(window:pageshow)': 'enCours.set(false)' },
})
export class SeConnecter {
  private readonly router = inject(Router);
  private readonly session = inject(Session);
  /** Page demandée avant la connexion (posée par roleGuard) ; uniquement une adresse interne. */
  private readonly retour = SeConnecter.interne(inject(ActivatedRoute).snapshot.queryParamMap.get('retour'));

  readonly points = [
    { icone: 'calendrier', texte: 'Suivez vos réservations et vos paiements' },
    { icone: 'boussole', texte: 'Échangez avec la communauté de voyageurs' },
    { icone: 'casque', texte: 'Accès dédié aux agences, guides et chauffeurs' },
  ];

  /** Redirection vers Keycloak en cours. */
  readonly enCours = signal(false);
  /** Vrai seulement si Keycloak a réellement ouvert une session. */
  readonly connecte = computed(() => !!this.session.utilisateur());
  readonly erreur = this.session.erreurConnexion;
  readonly survol = signal<RobotDemande | null>(null);
  readonly etatRobot = signal<RobotEtat>('WELCOME');
  readonly demande = computed<RobotDemande | null>(() => (this.connecte() ? 'SUCCESS' : this.enCours() ? 'LOADING' : this.survol()));

   constructor() {
    // Déjà connecté (retour de Keycloak ou session SSO) : la page demandée, sinon l'espace du rôle.
    const utilisateur = this.session.connecte();
    if (utilisateur) void this.redirigerApresConnexion(utilisateur.role);
  }

  /** Un professionnel dont le compte n'est pas ACTIF va sur la page d'attente. */
  private async redirigerApresConnexion(role: string) {
    if (['PRESTATAIRE', 'GUIDE', 'CHAUFFEUR'].includes(role)) {
      const statut = await this.session.statutCompte();
      if (statut && statut !== 'ACTIF') {
        await this.router.navigateByUrl('/compte-en-attente');
        return;
      }
    }
    await this.router.navigateByUrl(this.retour ?? SeConnecter.espace(role));
  }

  seConnecter() {
    this.enCours.set(true);
    this.session.login(this.retour ? `/login?retour=${encodeURIComponent(this.retour)}` : '/login');
  }

  static interne(url: string | null): string | null {
    return url && /^\/(?![/\\]|login)/.test(url) ? url : null;
  }

  static espace(role: string): string {
    return role === 'GUIDE' || role === 'CHAUFFEUR' ? '/professionnel'
      : role === 'PRESTATAIRE' ? '/prestataire' : role === 'ADMIN' ? '/admin'
        : role === 'TOURISTE' ? '/touriste' : '/';
  }
}
