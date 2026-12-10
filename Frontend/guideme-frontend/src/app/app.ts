import { Component, inject } from '@angular/core';
import { Router, RouterOutlet } from '@angular/router';
import { Navbar } from './core/navbar/navbar';
import { Footer } from './core/footer/footer';
import { Dialogue } from './core/dialogue/dialogue';
import { NotificationsOverlay } from './ms7-complaints-notifications/notifications-overlay';

@Component({
  imports: [RouterOutlet, Navbar, Footer, Dialogue, NotificationsOverlay],
  selector: 'app-root',
  template: `@if (!hideChrome) { <app-navbar /> }<router-outlet />@if (!hideChrome) { <app-footer /> }<app-dialogue /><app-notifications-overlay />`,
})
export class App {
  private readonly router = inject(Router);

  /** Pages plein écran sans navbar/footer publics (inscription, espace admin). */
  get hideChrome() {
    const path = this.router.url.split(/[?#]/)[0];
    return ['/register', '/signup', '/missions', '/professionnel'].includes(path) || path.startsWith('/professionnel/') || path.startsWith('/admin') || path.startsWith('/touriste') || path.startsWith('/prestataire');
  }
}
