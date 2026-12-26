import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { CatalogueStore } from '../admin/catalogue.store';
import { produitVisible } from '../visiteur/catalogue-public';
import { CREDITS, SECTIONS } from './sections.data';

@Component({
  selector: 'app-section-page',
  imports: [RouterLink],
  templateUrl: './section-page.html',
  styleUrl: './section-page.scss',
})
export class SectionPage {
  private readonly route = inject(ActivatedRoute);
  private readonly key = toSignal(this.route.data.pipe(map((d) => d['section'] as string)), { initialValue: null });

  private readonly store = inject(CatalogueStore);

  /** Activités publiées (MS2), affichées en cartes sur la page Activities. */
  readonly activites = computed(() => (this.key() === 'activities' ? this.store.activites().filter(produitVisible) : []));
  readonly imageDefaut = '/img/sahara.jpg';
  readonly extrait = (t: string | undefined) => ((t ?? '').length > 110 ? t!.slice(0, 107).trimEnd() + '…' : (t ?? ''));

  section = computed(() => SECTIONS.find((s) => s.key === this.key()) ?? SECTIONS[0]);
  all = SECTIONS;

  /** Crédits des photos affichées sur la page, sans doublon. */
  readonly credits = computed(() => [...new Set([this.section().hero, ...this.section().blocks.map((b) => b.img)])].map((i) => CREDITS[i]));
}
