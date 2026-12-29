import { Component, ElementRef, computed, inject, input } from '@angular/core';
import { Pagination, numerosDePage } from './paginer';

/** Barre de pagination sous les tableaux (produits et offres, espaces admin et prestataire). */
@Component({
  selector: 'app-pagination',
  template: `
    @if (etat().total()) {
      <span class="plage" role="status">{{ debut() }}–{{ fin() }} sur {{ etat().total() }}</span>
      <nav aria-label="Pagination du tableau">
        <button type="button" [disabled]="etat().page() === 0" (click)="aller(etat().page() - 1)" aria-label="Page précédente">‹ Précédent</button>
        @for (n of numeros(); track $index) {
          @if (n === null) { <span class="points">…</span> }
          @else { <button type="button" [class.on]="n === etat().page()" [attr.aria-current]="n === etat().page() ? 'page' : null" [attr.aria-label]="'Page ' + (n + 1)" (click)="aller(n)">{{ n + 1 }}</button> }
        }
        <button type="button" [disabled]="etat().page() === etat().pages() - 1" (click)="aller(etat().page() + 1)" aria-label="Page suivante">Suivant ›</button>
      </nav>
    }
  `,
  styles: `
    :host { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; padding: 14px 20px; border-top: 1px solid var(--line); }
    .plage { font-size: 13px; color: var(--muted); }
    nav { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
    button { min-width: 36px; height: 36px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; background: #fff; font-weight: 600; font-size: 14px; cursor: pointer; }
    button:hover:not(:disabled):not(.on) { border-color: #c3d0e8; background: #f7f9fe; }
    button.on { border-color: var(--blue); background: var(--blue); color: #fff; }
    button:disabled { opacity: .5; cursor: default; }
    .points { padding: 0 2px; color: var(--muted); }
  `,
})
export class PaginationTableau {
  private readonly hote = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly etat = input.required<Pagination>();

  readonly numeros = computed(() => numerosDePage(this.etat().pages(), this.etat().page()));
  readonly debut = computed(() => this.etat().page() * this.etat().taille + 1);
  readonly fin = computed(() => Math.min(this.debut() + this.etat().taille - 1, this.etat().total()));

  /** Change de page et remonte en haut du tableau s'il est sorti de l'écran. */
  aller(page: number) {
    this.etat().aller(page);
    const tableau = this.hote.nativeElement.closest<HTMLElement>('.card');
    if (tableau && tableau.getBoundingClientRect().top < 0) {
      tableau.style.scrollMarginTop = '80px'; // hauteur de la barre du haut, fixe
      tableau.scrollIntoView({ block: 'start' });
    }
  }
}
