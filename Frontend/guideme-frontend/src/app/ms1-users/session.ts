import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

export type Role = 'TOURISTE' | 'PRESTATAIRE' | 'ADMIN';
export interface Utilisateur {
  id: number;
  role: Role;
  nom?: string;
  email?: string;
  roleReel?: string;
  statut?: string;
}

/** Réponse de POST /api/auth/login (MS1). */
export interface LoginReponse {
  token: string;
  type: string;
  idUtilisateur: number;
  nom: string;
  prenom: string;
  email: string;
  role: string;
  statut: string;
}

/**
 * TEMPORAIRE, tant que personne n'est connecté : l'utilisateur est déduit de l'espace ouvert.
 * Les noms reprennent les identifiants des données de démonstration de MS2.
 */
export const NOMS: Record<number, string> = {
  1: 'Administration Guidini', 2: 'Agence Tunivoyages', 3: 'Heritage Travel', 4: 'Sahara Travel',
  5: 'Tunisia Tours', 6: 'Cap Bon Loisirs', 7: 'Blue Way Travel',
};

/** Gestion de session : connexion réelle via MS1 (JWT), sinon mode démonstration. */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly router = inject(Router);

  /** `null` : visiteur non connecté. */
  readonly utilisateur = signal<Utilisateur | null>(this.lireSession());

  /** Jeton JWT de MS1 (null si personne n'est connecté). */
  get token(): string | null {
    try { return localStorage.getItem('token'); } catch { return null; }
  }

  /** Enregistre la connexion réelle (réponse de MS1). */
  connecter(rep: LoginReponse) {
    const u: Utilisateur = {
      id: rep.idUtilisateur,
      role: this.versRoleSession(rep.role),
      roleReel: rep.role,
      nom: `${rep.prenom} ${rep.nom}`.trim(),
      email: rep.email,
      statut: rep.statut,
    };
    try {
      localStorage.setItem('token', rep.token);
      localStorage.setItem('user', JSON.stringify(u));
    } catch { /* stockage indisponible */ }
    this.utilisateur.set(u);
  }

  /** Page d'accueil de chaque rôle après la connexion. */
  redirectionPour(role: string): string {
    switch (role) {
      case 'ADMIN': return '/admin';
      case 'TOURISTE': return '/touriste';
      default: return '/prestataire'; // PRESTATAIRE, GUIDE, CHAUFFEUR
    }
  }

  /** TEMPORAIRE : sans connexion réelle, l'utilisateur est déduit de l'espace ouvert. */
  ouvrirEspace(url: string) {
    if (this.token) return; // connexion réelle : on ne touche pas à l'utilisateur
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
    this.router.navigateByUrl('/login');
  }

  private versRoleSession(role: string): Role {
    return role === 'ADMIN' ? 'ADMIN' : role === 'TOURISTE' ? 'TOURISTE' : 'PRESTATAIRE';
  }

  private lireSession(): Utilisateur | null {
    try {
      const brut = localStorage.getItem('user');
      return brut && localStorage.getItem('token') ? JSON.parse(brut) : null;
    } catch {
      return null;
    }
  }
}