import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Session } from '../session';

@Component({
  selector: 'app-compte-en-attente',
  imports: [RouterLink],
  template: `
    <main class="attente">
      <h1>{{ statut() === 'REFUSE' ? 'Compte refusé' : 'Compte en attente de validation' }}</h1>
      <p>
        @if (statut() === 'REFUSE') {
          Votre compte a été refusé par l'administrateur. Vous pouvez déposer de nouveaux documents.
        } @else {
          Votre compte sera activé dès que l'administrateur aura validé vos documents.
        }
      </p>
      <div class="actions">
<a [routerLink]="lienDocuments()">Déposer mes documents</a>
        <button type="button" (click)="verifier()">Vérifier à nouveau</button>
        <button type="button" (click)="session.logout()">Se déconnecter</button>
      </div>
      @if (message()) { <p class="info">{{ message() }}</p> }
    </main>
  `,
  styles: [`
    .attente { max-width: 560px; margin: 80px auto; padding: 32px; text-align: center;
      background: #fff; border-radius: 16px; box-shadow: 0 6px 24px rgba(0,0,0,.08); }
    .actions { display: flex; gap: 12px; justify-content: center; flex-wrap: wrap; margin-top: 24px; }
    a, button { padding: 10px 18px; border-radius: 999px; border: 1px solid #f97316; background: #f97316;
      color: #fff; font: inherit; cursor: pointer; text-decoration: none; }
    button { background: #fff; color: #f97316; }
    .info { margin-top: 16px; color: #555; }
  `],
})
export class CompteEnAttente {
  protected readonly session = inject(Session);
  private readonly router = inject(Router);
    /** Le prestataire n'a pas l'espace /professionnel : son profil est sur /profil. */
  protected readonly lienDocuments = computed(() =>
    this.session.connecte()?.role === 'PRESTATAIRE' ? '/profil' : '/professionnel/profil');
  protected readonly statut = signal<string | null>('EN_ATTENTE_VALIDATION');
  protected readonly message = signal('');

  async verifier() {
    const s = await this.session.statutCompte();
    this.statut.set(s);
    if (s === 'ACTIF') {
      const role = this.session.connecte()?.role ?? '';
      void this.router.navigateByUrl(this.session.redirectionPour(role));
    } else {
      this.message.set('Votre compte n\'est pas encore validé.');
    }
  }
}