import { Component, DestroyRef, ElementRef, afterNextRender, inject, signal, viewChild } from '@angular/core';

type Point = readonly [number, number];

/** L'avion quitte le logo, grandit, fait un tour de l'accueil puis s'en va. Une fois par ouverture de la page. */
@Component({
  selector: 'app-avion-tour',
  template: `
    @if (enVol()) {
      <svg #avion viewBox="284 30 82 74" aria-hidden="true">
        <path d="M358 38c3 5-3 9-9 12l-12 6-3 23-6 2-4-20-18 8-4 10-4 0-1-13-9-8 3-3 12 2 16-10-22-13 5-4 28 6 13-7c7-4 13-5 15 9z" />
      </svg>
    }
  `,
  styles: `
    svg { position: fixed; top: 0; left: 0; width: 110px; height: 100px; z-index: 2000; pointer-events: none; overflow: visible;
          filter: drop-shadow(0 14px 10px rgba(11, 42, 111, .35)); }
    path { fill: #0a2d66; stroke: #fff; stroke-width: 2.5; }
  `,
})
export class AvionTour {
  readonly enVol = signal(true);
  private readonly avion = viewChild<ElementRef<SVGElement>>('avion');

  constructor() {
    let depart: ReturnType<typeof setTimeout> | undefined;
    inject(DestroyRef).onDestroy(() => clearTimeout(depart));
    afterNextRender(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
        this.enVol.set(false);
        return;
      }
      const element = this.avion()?.nativeElement;
      if (!element) return;
      element.style.visibility = 'hidden';
      // L'avion du logo termine d'abord son decollage.
      depart = setTimeout(() => this.voler(element), 2500);
    });
  }

  private voler(element: SVGElement) {
    const l = window.innerWidth;
    const h = window.innerHeight;
    const logo = document.querySelector('img.logo-guidini')?.getBoundingClientRect();
    const sortie: Point = logo ? [logo.left + logo.width * .33, logo.top + logo.height * .15] : [60, 40];
    const trajet: Point[] = [sortie, [l * .45, h * .22], [l * .82, h * .3], [l * .78, h * .72], [l * .45, h * .8],
      [l * .16, h * .6], [l * .28, h * .3], [l * .62, h * .25], [l + 160, h * .08]];
    const grand = Math.min(1.5, l / 500);
    const etapes: Keyframe[] = [];
    let cap: number | undefined;
    const total = (trajet.length - 1) * 12;
    for (let i = 0; i <= total; i++) {
      const t = i / 12;
      const [x, y] = courbe(trajet, t);
      const [ax, ay] = courbe(trajet, Math.max(t - .05, 0));
      const [bx, by] = courbe(trajet, Math.min(t + .05, trajet.length - 1));
      // Le dessin pointe deja a 30 degres vers le haut.
      let angle = Math.atan2(by - ay, bx - ax) * 180 / Math.PI + 30;
      // Pas de demi-tour brusque quand l'angle passe de 180 a -180.
      if (cap !== undefined) angle += Math.round((cap - angle) / 360) * 360;
      cap = angle;
      const taille = .2 + (grand - .2) * Math.min(t / 2, 1);
      etapes.push({ transform: `translate(${x - 55}px, ${y - 50}px) rotate(${angle}deg) scale(${taille})`, offset: i / total });
    }
    element.style.visibility = 'visible';
    element.animate(etapes, { duration: 8000, easing: 'ease-in-out', fill: 'both' }).onfinish = () => this.enVol.set(false);
  }
}

/** Courbe de Catmull-Rom : passe par tous les points sans angle. */
function courbe(points: readonly Point[], t: number): Point {
  const i = Math.min(Math.floor(t), points.length - 2);
  const u = t - i;
  const [a, b, c, d] = [points[Math.max(i - 1, 0)], points[i], points[i + 1], points[Math.min(i + 2, points.length - 1)]];
  const axe = (k: 0 | 1) => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u
    + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u);
  return [axe(0), axe(1)];
}
