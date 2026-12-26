import { Component, DestroyRef, ElementRef, afterNextRender, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { RobotDemande, RobotEtat } from './robot-etats';
import { RobotScene } from './robot-scene';

/**
 * Mascotte 3D de Guidini. À charger avec `@defer` : Three.js reste ainsi hors du démarrage de l'application.
 * Sans WebGL, une image fixe du robot la remplace.
 */
@Component({
  selector: 'app-robot-mascot',
  templateUrl: './robot-mascot.component.html',
  styleUrl: './robot-mascot.component.scss',
})
export class RobotMascot {
  /** Éléments de la page que le robot sait montrer du doigt. */
  readonly connexion = input.required<HTMLElement>();
  readonly inscription = input.required<HTMLElement>();
  /** Ce que fait l'utilisateur ; `null` : le robot suit son propre cycle. */
  readonly demande = input<RobotDemande | null>(null);
  readonly etat = output<RobotEtat>();

  readonly secours = signal(false);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
  private readonly scene = signal<RobotScene | null>(null);

  constructor() {
    const destruction = inject(DestroyRef);
    effect(() => this.scene()?.demander(this.demande()));

    afterNextRender(() => {
      const canvas = this.canvas()!.nativeElement, fin = new AbortController();
      try {
        this.scene.set(new RobotScene(canvas, { connexion: this.connexion(), inscription: this.inscription() }, {
          immobile: matchMedia('(prefers-reduced-motion: reduce)').matches,
          surEtat: (e) => this.etat.emit(e),
        }));
      } catch {
        this.secours.set(true); // WebGL indisponible
        return;
      }
      const arreter = () => { fin.abort(); this.scene()?.liberer(); this.scene.set(null); };
      canvas.addEventListener('webglcontextlost', () => { arreter(); this.secours.set(true); }, { signal: fin.signal });
      addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') this.scene()?.suivre(e.clientX, e.clientY); }, { signal: fin.signal, passive: true });
      destruction.onDestroy(arreter);
    });
  }
}
