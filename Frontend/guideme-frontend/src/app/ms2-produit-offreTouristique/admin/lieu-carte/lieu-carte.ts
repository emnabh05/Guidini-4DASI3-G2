import { Component, ElementRef, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { toObservable, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { debounceTime, filter, switchMap, tap } from 'rxjs';
import { CarteLieux, PointCarte, Position } from '../../carte/carte-lieux';
import { NomLieu } from '../../carte/nom-lieu';
import { RechercheLieu } from '../../carte/recherche-lieu';

export type LieuChoisi = Position & { nom: string };

/** Plein écran : choisir un lieu en cliquant sur la carte ; son nom se remplit tout seul et reste modifiable. */
@Component({
  selector: 'app-lieu-carte',
  imports: [CarteLieux, RechercheLieu],
  template: `
    <dialog #boite aria-labelledby="lieu-titre" (cancel)="$event.preventDefault(); fermer.emit(null)">
      <header>
        <div>
          <h2 id="lieu-titre">{{ titre() }}</h2>
          <p>Cliquez sur la carte ou cherchez un lieu : son nom se remplit tout seul.</p>
        </div>
        <button type="button" class="btn icon" aria-label="Fermer" (click)="fermer.emit(null)">✕</button>
      </header>
      <div class="scene">
        <app-recherche-lieu class="cherche" (choisi)="trouver($event)" />
        <app-carte-lieux [points]="points()" [modifiable]="true" [montrer]="montrer()" (choisir)="cliquer($event)" />
      </div>
      <footer>
        <label for="lieu-nom">Lieu choisi</label>
        <input id="lieu-nom" class="input" maxlength="200" [value]="nom()" (input)="ecrire($any($event.target).value)"
          [placeholder]="attente() ? 'Recherche du nom…' : position() ? 'Écrivez le nom de ce lieu' : 'Cliquez d’abord sur la carte'" />
        <button type="button" class="btn" (click)="fermer.emit(null)">Annuler</button>
        <button type="button" class="btn primary" [disabled]="!position() || !nom().trim()" (click)="enregistrer()">Choisir ce lieu</button>
      </footer>
    </dialog>
  `,
  styleUrl: './lieu-carte.scss',
})
export class LieuCarte {
  readonly titre = input('Choisir un lieu');
  readonly depart = input<{ nom: string; latitude?: number | null; longitude?: number | null } | null>(null);
  /** Le lieu choisi, ou null si l'utilisateur annule. */
  readonly fermer = output<LieuChoisi | null>();

  readonly position = signal<Position | null>(null);
  readonly nom = signal('');
  readonly attente = signal(false);
  readonly montrer = signal<Position | null>(null);
  readonly points = computed<PointCarte[]>(() => (this.position() ? [{ ...this.position()!, titre: 'Lieu choisi' }] : []));
  /** Dernier clic dont le nom est à chercher. */
  private readonly aNommer = signal<Position | null>(null);
  private readonly boite = viewChild.required<ElementRef<HTMLDialogElement>>('boite');

  constructor() {
    const noms = inject(NomLieu);
    // Un court délai évite d'interroger le service à chaque clic d'une série.
    toObservable(this.aNommer).pipe(
      filter((p) => p !== null), debounceTime(500), switchMap((p) => noms.chercher(p).pipe(tap((nom) => {
        if (this.aNommer() !== p) return; // un nom a été écrit ou un autre lieu choisi entre-temps
        this.nom.set(nom);
        this.attente.set(false);
      }))), takeUntilDestroyed(),
    ).subscribe();
    afterNextRender(() => {
      this.boite().nativeElement.showModal();
      const d = this.depart();
      this.nom.set(d?.nom ?? '');
      if (d?.latitude != null && d.longitude != null) this.position.set({ latitude: d.latitude, longitude: d.longitude });
    });
  }

  cliquer(p: Position) {
    this.position.set(p);
    this.nom.set('');
    this.attente.set(true);
    this.aNommer.set(p);
  }

  trouver(l: LieuChoisi) {
    this.position.set({ latitude: l.latitude, longitude: l.longitude });
    this.montrer.set(l);
    this.ecrire(l.nom);
  }

  ecrire(nom: string) {
    this.aNommer.set(null);
    this.attente.set(false);
    this.nom.set(nom);
  }

  enregistrer() {
    this.fermer.emit({ ...this.position()!, nom: this.nom().trim() });
  }
}
