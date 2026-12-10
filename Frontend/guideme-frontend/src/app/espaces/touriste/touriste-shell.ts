import { Component, HostListener, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TouristeNav } from './touriste-nav';

/** Pages du catalogue vues depuis l'espace touriste : même en-tête que l'accueil touriste. */
@Component({
  selector: 'app-touriste-shell',
  imports: [RouterOutlet, TouristeNav],
  template: `<div [style.zoom]="zoom()"><app-touriste-nav /></div><router-outlet />`,
  styles: `:host { display: block; min-height: 100vh; background: #f8faff; overflow-x: hidden; }
    /* Les pages réservent 68 px pour la navbar publique fixe, absente ici. */
    :host ::ng-deep router-outlet + * { padding-top: 0; }`,
})
export class TouristeShell {
  zoom = signal(typeof window !== 'undefined' ? window.innerWidth / 1672 : 1);
  @HostListener('window:resize') onResize() { this.zoom.set(window.innerWidth / 1672); }
}
