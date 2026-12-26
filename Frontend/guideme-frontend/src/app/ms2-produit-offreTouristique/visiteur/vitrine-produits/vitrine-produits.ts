import { Component, ElementRef, computed, input, output, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MeteoBadge } from '../meteo/meteo-badge';
import { Carte } from '../catalogue-public';

/** Page « Produits » : les activités en bande à faire défiler, les circuits en grandes cartes avec leurs étapes. */
@Component({
  selector: 'app-vitrine-produits',
  imports: [RouterLink, MeteoBadge],
  templateUrl: './vitrine-produits.html',
  styleUrl: './vitrine-produits.scss',
})
export class VitrineProduits {
  readonly cartes = input.required<Carte[]>();
  /** Préfixe des liens : '/touriste' dans l'espace touriste. */
  readonly base = input('');
  readonly voirTout = output<'ACTIVITE' | 'CIRCUIT'>();

  readonly activites = computed(() => this.cartes().filter((c) => c.type === 'ACTIVITE'));
  readonly circuits = computed(() => this.cartes().filter((c) => c.type === 'CIRCUIT'));

  private readonly bande = viewChild<ElementRef<HTMLElement>>('bande');

  defiler(sens: number) {
    const el = this.bande()?.nativeElement;
    el?.scrollBy({ left: sens * el.clientWidth * 0.8, behavior: 'smooth' });
  }
}
