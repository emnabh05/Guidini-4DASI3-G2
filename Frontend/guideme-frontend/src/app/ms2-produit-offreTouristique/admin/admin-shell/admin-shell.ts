import { Component, HostListener, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive, RouterOutlet, NavigationEnd } from '@angular/router';
import { NAV_ADMIN } from '../../../espaces/admin/admin-nav';
import { Session } from '../../../ms1-users/session';
import { CatalogueStore } from '../catalogue.store';
import { ClocheNotifications } from '../../../ms7-complaints-notifications/cloche-notifications';

/** Mise en page de l'espace administrateur du catalogue (MS2) : barre latérale + barre du haut. */
@Component({
  selector: 'app-admin-shell',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ClocheNotifications],
  templateUrl: './admin-shell.html',
  styleUrl: './admin-shell.scss',
  encapsulation: ViewEncapsulation.None,
})
export class AdminShell {
  private readonly session = inject(Session);
  private readonly router = inject(Router);
  readonly store = inject(CatalogueStore);
  readonly nomAdmin = computed(() => [this.session.utilisateur()?.prenom, this.session.utilisateur()?.nom].filter(Boolean).join(' ') || 'Admin');

  readonly groupeOuvert = signal<string | null>(null);
  menuMobile = signal(false);
  menuOpen = signal(false);
  readonly photo = this.session.photo;
  @HostListener('document:click', ['$event']) fermerMenu(e: Event) {
    if (!(e.target as Element).closest('.adm-compte, .adm-menu')) this.menuOpen.set(false);
  }

  readonly nav = NAV_ADMIN;

  private readonly url = signal(this.router.url);
  groupeActif(n: typeof NAV_ADMIN[number]) {
    const path = this.url().split(/[?#]/)[0];
    return n.sub?.some(s => path === s.link || path.startsWith(s.link + '/')) ?? false;
  }

  basculer(lien: string) {
    this.groupeOuvert.update(ancien => ancien === lien ? null : lien);
  }

  constructor() {
    this.groupeOuvert.set(this.nav.find(n => this.groupeActif(n))?.link ?? null);
    this.router.events.pipe(takeUntilDestroyed()).subscribe((e) => {
      if (e instanceof NavigationEnd) {
        this.url.set(e.urlAfterRedirects);
        this.groupeOuvert.set(this.nav.find(n => this.groupeActif(n))?.link ?? null);
        this.menuMobile.set(false);
      }
    });
  }

  logout() {
    this.session.logout();
  }
}
