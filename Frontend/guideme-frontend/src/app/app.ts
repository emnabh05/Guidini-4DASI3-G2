import { Component, computed, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { Navbar } from './core/navbar/navbar';
import { Footer } from './core/footer/footer';
import { BoutonTheme } from './core/theme/bouton-theme';
import { Dialogue } from './core/dialogue/dialogue';
import { NotificationsOverlay } from './ms7-complaints-notifications/notifications-overlay';
import { Messagerie } from './ms7-complaints-notifications/messagerie';
import { Session } from './ms1-users/session';
import { Assistant } from './ms5-ai-recommendations/assistant';
import { ChoixInterets } from './ms5-ai-recommendations/choix-interets';

@Component({
  imports: [RouterOutlet, Navbar, Footer, Dialogue, NotificationsOverlay, BoutonTheme, ChoixInterets, Assistant, Messagerie],
  selector: 'app-root',
  template: `@if (!hideChrome) { <app-navbar /> }<router-outlet />@if (!hideChrome) { <app-footer /> }<app-dialogue /><app-notifications-overlay />@if (!estTableauDeBord) { <app-bouton-theme /> }<app-assistant /><app-choix-interets />@if (avecMessagerie()) { @defer (on idle) { <app-messagerie /> } }`,
})
export class App {
  private readonly router = inject(Router);
  private readonly session = inject(Session);

  /** Messagerie MS7, chargée à part après la connexion pour ne pas alourdir le démarrage. */
  readonly avecMessagerie = computed(() => !!this.session.utilisateur());

  /** Le tableau de bord admin a déjà son bouton de thème dans la barre du haut. */
  get estTableauDeBord() { return this.router.url.split(/[?#]/)[0] === '/admin'; }

  /** Pages plein écran sans navbar/footer publics (inscription, espace admin). */
  get hideChrome() {
    const path = this.router.url.split(/[?#]/)[0];
    return ['/register', '/signup', '/missions', '/professionnel'].includes(path) || path.startsWith('/professionnel/') || path.startsWith('/admin') || path.startsWith('/touriste') || path.startsWith('/prestataire');
  }
}
