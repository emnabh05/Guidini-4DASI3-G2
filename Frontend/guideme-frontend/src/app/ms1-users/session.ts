import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

export type Role = 'TOURISTE' | 'PRESTATAIRE' | 'ADMIN';
export interface Utilisateur { id: number; role: Role; }

/**
 * TEMPORAIRE, en attendant la connexion MS1 : l'utilisateur est déduit de l'espace ouvert.
 * Les noms reprennent les identifiants des données de démonstration de MS2.
 */
export const NOMS: Record<number, string> = {
  1: 'Administration Guidini', 2: 'Agence Tunivoyages', 3: 'Heritage Travel', 4: 'Sahara Travel',
  5: 'Tunisia Tours', 6: 'Cap Bon Loisirs', 7: 'Blue Way Travel',
};

/** Gestion de session : à brancher plus tard sur le microservice d'authentification. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly router = inject(Router);
  readonly token = signal(typeof window === 'undefined' ? null :
    sessionStorage.getItem('token') ?? localStorage.getItem('token'));

  connecter(token: string, memoriser: boolean) {
    localStorage.removeItem('token');
    sessionStorage.removeItem('token');
    (memoriser ? localStorage : sessionStorage).setItem('token', token);
    this.token.set(token);
  }

  /** `null` : visiteur non connecté. */
  readonly utilisateur = signal<Utilisateur | null>(null);

  /** Identité lue dans le jeton MS1 (claims `id` et `role`) ; sans jeton, repli sur l'espace ouvert (démo). */
  ouvrirEspace(url: string) {
    const connecte = lireJeton(this.token());
    if (connecte) {
      this.utilisateur.set(connecte);
      return;
    }
    this.utilisateur.set(
      url.startsWith('/admin') ? { id: 1, role: 'ADMIN' }
        : url.startsWith('/prestataire') ? { id: 2, role: 'PRESTATAIRE' }
          : url.startsWith('/touriste') ? { id: 100, role: 'TOURISTE' }
            : null,
    );
  }

  logout() {
    try {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      sessionStorage.clear();
    } catch { /* stockage indisponible */ }
    this.utilisateur.set(null);
    this.token.set(null);
    this.router.navigateByUrl('/login');
  }
}

/** Lit `id` et `role` dans la charge utile du JWT (la signature est vérifiée par la Gateway). */
export function lireJeton(token: string | null): Utilisateur | null {
  try {
    const base64 = token?.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
    if (!base64) return null;
    const claims = JSON.parse(atob(base64));
    const roles: Role[] = ['TOURISTE', 'PRESTATAIRE', 'ADMIN'];
    const expire = typeof claims.exp === 'number' && claims.exp * 1000 < Date.now();
    return Number.isInteger(claims.id) && roles.includes(claims.role) && !expire
      ? { id: claims.id, role: claims.role } : null;
  } catch {
    return null;
  }
}
