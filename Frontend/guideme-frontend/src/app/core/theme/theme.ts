import { Injectable, effect, signal } from '@angular/core';

const CLE = 'guidini-theme';

/** Mode clair / sombre de toute l'application ; la préférence est conservée dans le navigateur. */
@Injectable({ providedIn: 'root' })
export class Theme {
  readonly sombre = signal(typeof localStorage !== 'undefined' && localStorage.getItem(CLE) === 'sombre');

  constructor() {
    effect(() => {
      if (typeof document === 'undefined') return;
      document.documentElement.classList.toggle('sombre', this.sombre());
      localStorage.setItem(CLE, this.sombre() ? 'sombre' : 'clair');
    });
  }

  basculer() {
    this.sombre.update((actif) => !actif);
  }
}
