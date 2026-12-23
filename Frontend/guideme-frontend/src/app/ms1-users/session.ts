import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

export type Role = 'TOURISTE' | 'PRESTATAIRE' | 'GUIDE' | 'CHAUFFEUR' | 'ADMIN';
export interface Utilisateur {
  id: number;
  role: Role;
  nom?: string;
  prenom?: string;
  email?: string;
  roleReel?: string;
}

/**
 * TEMPORAIRE, en attendant la connexion MS1 : l'utilisateur est déduit de l'espace ouvert.
 * Les noms reprennent les identifiants des données de démonstration de MS2.
 */
export const NOMS: Record<number, string> = {
  1: 'Administration Guidini', 2: 'Agence Tunivoyages', 3: 'Heritage Travel', 4: 'Sahara Travel',
  5: 'Tunisia Tours', 6: 'Cap Bon Loisirs', 7: 'Blue Way Travel',
};

/** Gestion de session : lit le jeton JWT et les informations utilisateur MS1. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly router = inject(Router);
  readonly token = signal(typeof window === 'undefined' ? null :
    sessionStorage.getItem('token') ?? localStorage.getItem('token'));

  /** `null` : visiteur non connecté. */
  readonly utilisateur = signal<Utilisateur | null>(this.lireSessionInitiale());

  connecter(
    token: string,
    memoriser: boolean,
    profil?: { idUtilisateur?: number; nom?: string; prenom?: string; email?: string; role?: Role },
  ) {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    sessionStorage.removeItem('token');
    sessionStorage.removeItem('user');
    const storage = memoriser ? localStorage : sessionStorage;
    storage.setItem('token', token);
    this.token.set(token);

    const jeton = lireJeton(token);
    if (jeton || profil?.idUtilisateur) {
      const user: Utilisateur = {
        id: profil?.idUtilisateur ?? jeton!.id,
        role: profil?.role ?? jeton!.role,
        nom: profil?.nom,
        prenom: profil?.prenom,
        email: profil?.email,
      };
      storage.setItem('user', JSON.stringify(user));
      this.utilisateur.set(user);
    }
  }

  /** Met à jour le profil de l'utilisateur connecté (ex: après récupération depuis MS1). */
  definirProfil(profil: Utilisateur) {
    this.utilisateur.set(profil);
    if (typeof window === 'undefined') return;
    const storage = sessionStorage.getItem('token') ? sessionStorage : localStorage;
    if (storage.getItem('token')) {
      storage.setItem('user', JSON.stringify(profil));
    }
  }

  /** Utilisateur connecté via le jeton MS1 (même hors d'un espace dédié comme /communaute). */
  connecte(): Utilisateur | null {
    const jeton = lireJeton(this.token());
    if (!jeton) return null;
    const actuel = this.utilisateur() ?? this.lireUserStocke();
    if (actuel && actuel.id === jeton.id) {
      return { ...jeton, nom: actuel.nom, prenom: actuel.prenom, email: actuel.email };
    }
    return jeton;
  }

  /** Identité lue dans le jeton MS1 (claims `id` et `role`) ; sans jeton, repli sur l'espace ouvert (démo). */
  ouvrirEspace(url: string) {
    const connecte = this.connecte();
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
    /** Page d'accueil de chaque rôle après la connexion. */
  redirectionPour(role: string): string {
    switch (role) {
      case 'ADMIN': return '/admin';
      case 'GUIDE':
      case 'CHAUFFEUR': return '/professionnel';
      case 'PRESTATAIRE': return '/prestataire';
      case 'TOURISTE': return '/touriste';
      default: return '/';
    }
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

  private lireSessionInitiale(): Utilisateur | null {
    if (typeof window === 'undefined') return null;
    const jeton = lireJeton(sessionStorage.getItem('token') ?? localStorage.getItem('token'));
    if (!jeton) return null;
    const stocke = this.lireUserStocke();
    return stocke && stocke.id === jeton.id ? { ...jeton, ...stocke } : jeton;
  }

  private lireUserStocke(): Utilisateur | null {
    try {
      const brut = sessionStorage.getItem('user') ?? localStorage.getItem('user');
      return brut ? JSON.parse(brut) : null;
    } catch {
      return null;
    }
  }
}

/** Lit `id` et `role` dans la charge utile du JWT (la signature est vérifiée par la Gateway). */
export function lireJeton(token: string | null): Utilisateur | null {
  try {
    const base64 = token?.split('.')[1]?.replace(/-/g, '+').replace(/_/g, '/');
    if (!base64) return null;
    const claims = JSON.parse(atob(base64));
    const roles: Role[] = ['TOURISTE', 'PRESTATAIRE', 'GUIDE', 'CHAUFFEUR', 'ADMIN'];
    const expire = typeof claims.exp === 'number' && claims.exp * 1000 < Date.now();
    return Number.isInteger(claims.id) && roles.includes(claims.role) && !expire
      ? { id: claims.id, role: claims.role } : null;
  } catch {
    return null;
  }
}
