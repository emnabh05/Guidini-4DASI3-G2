import { Component, HostListener, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Notification, NotificationsService } from './notifications.service';

/** Durée d'affichage du pop-up avant fermeture automatique. */
const DUREE_TOAST_MS = 7000;

/**
 * Panneau déroulant ouvert par la cloche (en haut à droite) et pop-up d'arrivée de notifications.
 * Les boutons qui ouvrent le panneau portent l'attribut `data-cloche` : un clic ailleurs le referme.
 */
@Component({
  selector: 'app-notifications-overlay',
  imports: [RouterLink],
  template: `
    @if (etat.panneau()) {
      <aside id="panneau-notifications" class="panneau" aria-label="Panneau de notifications"
             (keydown.escape)="etat.panneau.set(false)">
        <header>
          <div class="titre">
            <h2>Notifications</h2>
            @if (etat.nonLues()) { <span class="pastille">{{ etat.nonLues() }} nouvelle{{ etat.nonLues() > 1 ? 's' : '' }}</span> }
          </div>
          <button type="button" class="fermer" aria-label="Fermer le panneau" (click)="etat.panneau.set(false)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
          @if (etat.liste().length) {
            <div class="barre">
              <span>Les plus récentes en premier</span>
              <span class="actions">
                @if (etat.nonLues()) {
                  <button type="button" class="lien" (click)="etat.lire()">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12.5l4 4L14 8M10 16.5l1 1L22 7" /></svg>Tout marquer comme lu
                  </button>
                }
                <button type="button" class="lien danger" (click)="toutSupprimer()">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>Tout supprimer
                </button>
              </span>
            </div>
          }
        </header>

        <div class="liste">
          @if (!etat.connecte()) {
            <p class="vide"><a routerLink="/login" (click)="etat.panneau.set(false)">Connectez-vous</a> pour consulter vos notifications.</p>
          } @else {
            @if (etat.erreur()) { <p class="erreur" role="alert">{{ etat.erreur() }}</p> }
            @for (n of etat.liste(); track n.id) {
              <button type="button" class="notif" [class.non-lue]="!n.lueLe" [attr.data-ton]="ton(n)"
                      (click)="ouvrirNotification(n)" [attr.aria-label]="n.titre + (n.lueLe ? '' : ', non lue')">
                <span class="icone" aria-hidden="true"><svg viewBox="0 0 24 24"><path [attr.d]="icone(n)" /></svg></span>
                <span class="texte">
                  <strong>{{ n.titre }}</strong>
                  <span class="message">{{ n.message }}</span>
                  <time [attr.datetime]="n.creeLe">{{ dateRelative(n.creeLe) }}</time>
                </span>
                @if (!n.lueLe) { <span class="point" aria-hidden="true"></span> }
              </button>
            } @empty {
              @if (!etat.erreur()) {
                <div class="vide">
                  <span class="icone-vide" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" /></svg></span>
                  <strong>Tout est à jour</strong>
                  <span>Aucune notification pour le moment.</span>
                </div>
              }
            }
          }
        </div>

        @if (etat.page() || etat.liste().length === 50) {
          <footer>
            <button type="button" class="lien" [disabled]="etat.page() === 0" (click)="etat.afficherPage(etat.page() - 1)">‹ Plus récentes</button>
            <button type="button" class="lien" [disabled]="etat.liste().length < 50" (click)="etat.afficherPage(etat.page() + 1)">Plus anciennes ›</button>
          </footer>
        }
      </aside>
    }

    @if (confirmation(); as etape) {
      <div class="voile" (click)="fermerConfirmation()">
        <div class="modal-confirm" role="alertdialog" aria-modal="true" aria-labelledby="modal-titre" (click)="$event.stopPropagation()">
          @if (etape === 'demande') {
            <span class="m-icone danger" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" /></svg>
            </span>
            <h3 id="modal-titre">Supprimer toutes les notifications ?</h3>
            <p>Vous allez supprimer {{ etat.liste().length }} notification{{ etat.liste().length > 1 ? 's' : '' }}. Cette action est définitive.</p>
            <div class="m-actions">
              <button type="button" class="m-annuler" (click)="fermerConfirmation()">Annuler</button>
              <button type="button" class="m-supprimer" (click)="confirmerSuppression()">Oui, tout supprimer</button>
            </div>
          } @else if (etape === 'en-cours') {
            <span class="m-icone" aria-hidden="true"><span class="spinner"></span></span>
            <h3 id="modal-titre">Suppression en cours…</h3>
          } @else {
            <span class="m-icone succes" aria-hidden="true">
              <svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
            </span>
            <h3 id="modal-titre">Notifications supprimées</h3>
            <p>Votre liste de notifications est maintenant vide.</p>
          }
        </div>
      </div>
    }

    @if (etat.toast(); as toast) {
      <aside class="toast" role="status" (mouseenter)="suspendre()" (mouseleave)="reprendre()">
        <span class="toast-icone" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0" /></svg>
        </span>
        <div class="toast-texte">
          <strong>{{ toast.titre }}</strong>
          <p>{{ toast.message }}</p>
          <button type="button" class="voir" data-cloche (click)="voir()">Voir les notifications</button>
        </div>
        <button type="button" class="fermer" aria-label="Fermer l’alerte" (click)="etat.toast.set(null)">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
        <span class="progression" [class.pause]="enPause()" aria-hidden="true"></span>
      </aside>
    }
  `,
  styles: `
    :host { --bleu: #0b2a6f; --orange: #f26a1b; --gris: #64748b; --bord: #e6ecf5; font-family: inherit; }
    svg { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    button { font: inherit; cursor: pointer; }

    /* ---------- Panneau déroulant ---------- */
    .panneau {
      position: fixed; inset-block-start: 76px; inset-inline-end: 24px; z-index: 1000;
      width: min(420px, calc(100vw - 24px)); max-height: min(560px, calc(100dvh - 96px));
      display: flex; flex-direction: column; overflow: hidden;
      background: rgba(255, 255, 255, .97); backdrop-filter: blur(14px);
      border: 1px solid var(--bord); border-radius: 20px;
      box-shadow: 0 24px 60px rgba(11, 42, 111, .18), 0 2px 6px rgba(11, 42, 111, .06);
      animation: deroule .2s cubic-bezier(.2, .8, .2, 1);
      transform-origin: top right;
    }
    .panneau::before {
      content: ''; position: absolute; inset-block-start: -7px; inset-inline-end: 34px; width: 14px; height: 14px;
      background: #fff; border-inline-start: 1px solid var(--bord); border-block-start: 1px solid var(--bord); transform: rotate(45deg);
    }
    header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 8px; padding: 16px 14px 10px 18px; border-bottom: 1px solid var(--bord); }
    .barre { flex-basis: 100%; display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--gris); }
    .barre .lien { display: inline-flex; align-items: center; gap: 5px; margin-inline-end: -4px; }
    .barre .actions { display: inline-flex; align-items: center; gap: 4px; }
    .lien.danger { color: #c62828; }
    .lien.danger:hover:not(:disabled) { background: #fdecec; }
    .barre .lien svg { width: 15px; height: 15px; }
    .titre { display: flex; align-items: center; gap: 8px; min-width: 0; }
    h2 { margin: 0; white-space: nowrap; font-size: 17px; font-weight: 800; color: var(--bleu); }
    .pastille { white-space: nowrap; padding: 3px 9px; border-radius: 999px; background: #fff1e8; color: var(--orange); font-size: 12px; font-weight: 700; }
    .lien { white-space: nowrap; border: 0; background: none; color: #1d5bd8; font-size: 13px; font-weight: 600; padding: 6px 8px; border-radius: 8px; }
    .lien:hover:not(:disabled) { background: #eef4ff; }
    .lien:disabled { color: #b5c0d3; cursor: default; }
    .fermer { display: grid; place-items: center; width: 32px; height: 32px; border: 0; border-radius: 50%; background: none; color: var(--gris); }
    .fermer:hover { background: #f1f5fb; color: var(--bleu); }
    .fermer svg { width: 18px; height: 18px; }

    .barre { flex-wrap: wrap; }
    .barre > span:first-child { white-space: nowrap; }

    /* ---------- Fenêtre de confirmation ---------- */
    .voile { position: fixed; inset: 0; z-index: 1200; display: grid; place-items: center; padding: 16px;
      background: rgba(11, 42, 111, .38); backdrop-filter: blur(3px); animation: fondu .18s ease; }
    .modal-confirm { width: min(400px, 100%); text-align: center; padding: 30px 28px 24px; background: #fff; border-radius: 22px;
      box-shadow: 0 30px 70px rgba(11, 42, 111, .3); animation: saut .22s cubic-bezier(.2, .9, .3, 1.2); }
    .m-icone { display: grid; place-items: center; width: 64px; height: 64px; margin: 0 auto 16px; border-radius: 50%; background: #eef4ff; color: var(--bleu); }
    .m-icone svg { width: 30px; height: 30px; }
    .m-icone.danger { background: #fdecec; color: #c62828; }
    .m-icone.succes { background: #e6f7ee; color: #1a9a5b; animation: saut .3s ease; }
    .modal-confirm h3 { margin: 0 0 8px; font-size: 19px; font-weight: 800; color: var(--bleu); }
    .modal-confirm p { margin: 0; color: var(--gris); line-height: 1.5; font-size: 14.5px; }
    .m-actions { display: flex; gap: 10px; margin-top: 22px; }
    .m-actions button { flex: 1; padding: 12px 14px; border-radius: 999px; font-weight: 700; font-size: 14px; border: 1.5px solid transparent; transition: .15s; }
    .m-annuler { background: #fff; border-color: #d6dff0 !important; color: var(--bleu); }
    .m-annuler:hover { background: #f1f5fb; }
    .m-supprimer { background: #d93636; color: #fff; box-shadow: 0 8px 18px rgba(217, 54, 54, .32); }
    .m-supprimer:hover { background: #c22a2a; }
    .spinner { width: 28px; height: 28px; border-radius: 50%; border: 3px solid #cfdaf3; border-top-color: var(--bleu); animation: tourne .7s linear infinite; }
    @keyframes fondu { from { opacity: 0; } }
    @keyframes saut { from { opacity: 0; transform: scale(.85) translateY(10px); } }
    @keyframes tourne { to { transform: rotate(360deg); } }

    .liste { overflow-y: auto; padding: 8px; display: grid; gap: 4px; }
    .notif {
      position: relative; display: flex; align-items: flex-start; gap: 12px; width: 100%; text-align: start;
      padding: 12px; border: 0; border-radius: 14px; background: none; color: inherit; transition: background .15s;
    }
    .notif:hover { background: #f5f8fd; }
    .notif.non-lue { background: #f3f7ff; }
    .notif.non-lue:hover { background: #e9f0ff; }
    .notif.non-lue:not(:hover) { cursor: pointer; }
    .icone { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; }
    .icone svg { width: 20px; height: 20px; }
    [data-ton='info'] .icone { background: #fff1e8; color: var(--orange); }
    [data-ton='succes'] .icone { background: #e7f8ef; color: #12a150; }
    [data-ton='refus'] .icone { background: #fdecec; color: #e5483d; }
    [data-ton='neutre'] .icone { background: #eef3fb; color: #1d5bd8; }
    .texte { display: grid; gap: 3px; min-width: 0; }
    .texte strong { font-size: 14px; color: var(--bleu); }
    .message { font-size: 13px; color: #42506a; line-height: 1.4; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
    time { font-size: 12px; color: var(--gris); }
    .point { position: absolute; inset-block-start: 18px; inset-inline-end: 14px; width: 9px; height: 9px; border-radius: 50%; background: var(--orange); box-shadow: 0 0 0 3px #fff1e8; }
    .notif.non-lue .texte { padding-inline-end: 16px; }

    .vide { display: grid; justify-items: center; gap: 6px; padding: 36px 16px; text-align: center; color: var(--gris); font-size: 13px; }
    .vide strong { color: var(--bleu); font-size: 15px; }
    .icone-vide { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: #eef3fb; color: #1d5bd8; margin-bottom: 4px; }
    .icone-vide svg { width: 26px; height: 26px; }
    .erreur { margin: 8px; padding: 10px 12px; border-radius: 12px; background: #fdecec; color: #b3261e; font-size: 13px; }
    footer { display: flex; justify-content: space-between; padding: 8px 12px; border-top: 1px solid var(--bord); }

    /* ---------- Pop-up d'arrivée ---------- */
    .toast {
      position: fixed; inset-block-start: 88px; inset-inline-end: 24px; z-index: 1001; overflow: hidden;
      display: flex; align-items: flex-start; gap: 14px; width: min(380px, calc(100vw - 24px)); box-sizing: border-box;
      padding: 16px 14px 18px 16px; border-radius: 18px; background: #fff; color: var(--bleu);
      border: 1px solid var(--bord); box-shadow: 0 20px 50px rgba(11, 42, 111, .2);
      animation: glisse .35s cubic-bezier(.2, .9, .3, 1.2);
    }
    .toast-icone {
      flex: none; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 14px; color: #fff;
      background: linear-gradient(135deg, #ff8a3d, var(--orange)); box-shadow: 0 8px 18px rgba(242, 106, 27, .35);
      animation: sonne 1.2s ease-in-out .35s 2;
    }
    .toast-icone svg { width: 22px; height: 22px; }
    .toast-texte { flex: 1; min-width: 0; }
    .toast-texte strong { display: block; font-size: 15px; font-weight: 800; }
    .toast-texte p { margin: 4px 0 12px; font-size: 13.5px; color: #42506a; line-height: 1.4; }
    .voir { border: 0; padding: 8px 14px; border-radius: 999px; background: var(--bleu); color: #fff; font-size: 13px; font-weight: 700; transition: transform .15s, background .15s; }
    .voir:hover { background: #163d94; transform: translateY(-1px); }
    .toast .fermer { margin: -4px -2px 0 0; }
    .progression { position: absolute; inset-inline: 0; inset-block-end: 0; height: 3px; background: linear-gradient(90deg, #ff8a3d, var(--orange)); transform-origin: left; animation: decompte 7000ms linear forwards; }
    .progression.pause { animation-play-state: paused; }

    @keyframes deroule { from { opacity: 0; transform: translateY(-8px) scale(.97); } }
    @keyframes glisse { from { opacity: 0; transform: translateX(40px); } }
    @keyframes sonne { 0%, 100% { transform: rotate(0); } 15% { transform: rotate(14deg); } 30% { transform: rotate(-12deg); } 45% { transform: rotate(8deg); } 60% { transform: rotate(-5deg); } }
    @keyframes decompte { to { transform: scaleX(0); } }
    @media (prefers-reduced-motion: reduce) { .panneau, .toast, .toast-icone, .progression { animation: none; } }
    @media (max-width: 600px) { .panneau, .toast { inset-inline-end: 12px; } }
  `,
})
export class NotificationsOverlay {
  readonly etat = inject(NotificationsService);
  private readonly relatif = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
  private minuterie?: ReturnType<typeof setTimeout>;
  private restant = DUREE_TOAST_MS;
  private debut = 0;
  readonly enPause = signal(false);

  constructor() {
    // Chaque nouveau pop-up se ferme seul après DUREE_TOAST_MS (en pause pendant le survol).
    effect(() => {
      const toast = this.etat.toast();
      clearTimeout(this.minuterie);
      this.enPause.set(false);
      if (toast) {
        this.restant = DUREE_TOAST_MS;
        this.planifier();
      }
    });
  }

  voir() {
    this.etat.toast.set(null);
    if (this.etat.page()) this.etat.afficherPage(0);
    this.etat.panneau.set(true);
  }

  /** Un clic sur une notification non lue la marque comme lue. */
  /** Étapes de la fenêtre « Tout supprimer » : demande, suppression en cours, succès. */
  readonly confirmation = signal<'demande' | 'en-cours' | 'fait' | null>(null);

  toutSupprimer(): void {
    this.confirmation.set('demande');
  }

  fermerConfirmation(): void {
    if (this.confirmation() !== 'en-cours') this.confirmation.set(null);
  }

  async confirmerSuppression(): Promise<void> {
    this.confirmation.set('en-cours');
    await this.etat.supprimerTout();
    if (this.etat.erreur()) {
      this.confirmation.set(null);
      return;
    }
    this.confirmation.set('fait');
    setTimeout(() => { if (this.confirmation() === 'fait') this.confirmation.set(null); }, 1800);
  }

  ouvrirNotification(n: Notification): void {
    if (!n.lueLe) void this.etat.lire(n.id);
  }

  suspendre() {
    clearTimeout(this.minuterie);
    this.restant -= Date.now() - this.debut;
    this.enPause.set(true);
  }

  reprendre() {
    this.enPause.set(false);
    this.planifier();
  }

  /** Clic en dehors du panneau (et hors d'une cloche) : on le referme. */
  @HostListener('document:click', ['$event'])
  clicDocument(e: MouseEvent) {
    if (!this.etat.panneau()) return;
    const cible = e.target as Element | null;
    if (cible?.closest('#panneau-notifications, [data-cloche], app-cloche-notifications, .voile')) return;
    this.etat.panneau.set(false);
  }

  @HostListener('document:keydown.escape')
  echap() {
    if (this.confirmation()) return this.fermerConfirmation();
    this.etat.panneau.set(false);
  }

  ton(n: Notification): 'succes' | 'refus' | 'info' | 'neutre' {
    if (n.type.endsWith('REFUSED') || n.type.endsWith('CANCELLED') || n.type === 'PROFESSIONAL_NOT_SELECTED') return 'refus';
    if (n.type.endsWith('PUBLISHED') || n.type.endsWith('SELECTED') || n.type.endsWith('ACCEPTED')) return 'succes';
    if (n.type.endsWith('SUBMITTED')) return 'info';
    return 'neutre';
  }

  icone(n: Notification) {
    switch (this.ton(n)) {
      case 'refus': return 'M12 3a9 9 0 100 18 9 9 0 000-18M9 9l6 6M15 9l-6 6';
      case 'succes': return 'M12 3a9 9 0 100 18 9 9 0 000-18M8 12.5l2.5 2.5L16 9.5';
      case 'info': return 'M12 3v12M7 8l5-5 5 5M5 21h14';
      default: return 'M3 6h18v12H3zM3 7l9 6 9-6';
    }
  }

  dateRelative(date: string) {
    const minutes = Math.min(0, Math.trunc((Date.parse(date) - Date.now()) / 60_000));
    if (minutes > -1) return 'à l’instant';
    if (minutes > -60) return this.relatif.format(minutes, 'minute');
    const heures = Math.trunc(minutes / 60);
    return heures > -24 ? this.relatif.format(heures, 'hour') : this.relatif.format(Math.trunc(heures / 24), 'day');
  }

  private planifier() {
    this.debut = Date.now();
    this.minuterie = setTimeout(() => this.etat.toast.set(null), Math.max(this.restant, 0));
  }
}
