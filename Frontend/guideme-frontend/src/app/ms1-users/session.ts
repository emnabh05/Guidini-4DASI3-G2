import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import Keycloak from 'keycloak-js';

export type Role = 'TOURISTE' | 'PRESTATAIRE' | 'GUIDE' | 'CHAUFFEUR' | 'ADMIN';
export interface Utilisateur {
  id: number;
  role: Role;
  nom?: string;
  prenom?: string;
  email?: string;
  roleReel?: string;
}

/** Noms d'affichage des agences des données de démonstration de MS2. */
export const NOMS: Record<number, string> = {
  1: 'Administration Guidini', 2: 'Agence Tunivoyages', 3: 'Heritage Travel', 4: 'Sahara Travel',
  5: 'Tunisia Tours', 6: 'Cap Bon Loisirs', 7: 'Blue Way Travel',
};

/** Client public Keycloak : jamais de Client Secret dans Angular (Authorization Code + PKCE S256). */
export const KEYCLOAK_CONFIG = { url: 'http://localhost:8180', realm: 'Guidini', clientId: 'guidini-frontend' };

/** Rôles métier, du plus puissant au moins puissant (offline_access, uma_authorization… sont ignorés). */
const ROLES: Role[] = ['ADMIN', 'PRESTATAIRE', 'GUIDE', 'CHAUFFEUR', 'TOURISTE'];

/**
 * Session : l'authentification est entièrement déléguée à Keycloak (page de connexion Keycloak, PKCE).
 * Les jetons restent EN MÉMOIRE (aucun localStorage/sessionStorage) ; la session survit à un rechargement grâce au
 * cookie SSO de Keycloak (check-sso). Les guards et l'affichage ne sont que de l'ergonomie : les vraies autorisations
 * sont vérifiées par la Gateway et chaque microservice.
 */
@Injectable({ providedIn: 'root' })
export class Session {
  private readonly router = inject(Router);
  private readonly keycloak = new Keycloak(KEYCLOAK_CONFIG);
  private actualisation?: ReturnType<typeof setInterval>;

  /** access token courant ; change à chaque rafraîchissement (le flux SSE se reconnecte alors avec le nouveau). */
  readonly token = signal<string | null>(null);
  /** `null` : visiteur non connecté. */
  readonly utilisateur = signal<Utilisateur | null>(null);
   /** Photo de profil (data URL) lue dans MS1 ; null = avatar par défaut. */
  readonly photo = signal<string | null>(null);

  /** Appelé au démarrage de l'application (APP_INITIALIZER) : restaure la session SSO sans rediriger le visiteur. */
  async initialiser(): Promise<void> {
    if (typeof window === 'undefined') return;
    try {
      await this.keycloak.init({
        onLoad: 'check-sso',
        pkceMethod: 'S256',
        checkLoginIframe: false,
        silentCheckSsoRedirectUri: `${window.location.origin}/silent-check-sso.html`,
      });
    } catch {
      return; // Keycloak injoignable : l'application reste utilisable en visiteur (catalogue public).
    }
    this.keycloak.onTokenExpired = () => void this.rafraichir(-1);
    this.keycloak.onAuthLogout = () => this.vider();
    this.synchroniser();
    this.actualisation = setInterval(() => void this.rafraichir(120), 30_000);
  }

  /** Redirige vers la page de connexion Keycloak, puis revient sur l'espace correspondant au rôle. */
  login(redirection = '/') {
    void this.keycloak.login({ redirectUri: window.location.origin + redirection });
  }

  /** Jeton frais pour un appel API (rafraîchi s'il expire dans moins de 30 s) ; `null` si non connecté. */
  async jetonPourAppel(): Promise<string | null> {
    if (!this.keycloak.authenticated) return null;
    await this.rafraichir(30);
    return this.keycloak.token ?? null;
  }

  /** Utilisateur connecté (identité lue dans le jeton Keycloak : claim `guidini_id` et rôles du realm). */
  connecte(): Utilisateur | null {
    return this.utilisateur();
  }

  /** Met à jour le profil affiché (ex. après lecture dans MS1). */
  definirProfil(profil: Utilisateur) {
    this.utilisateur.set(profil);
  }
    /** Met à jour nom/prénom affichés après modification du profil (le jeton Keycloak garde l'ancien nom). */
  majIdentite(prenom: string, nom: string) {
    const u = this.utilisateur();
    if (u) this.utilisateur.set({ ...u, prenom, nom });
  }

  /** Conserve l'identité du jeton ; un visiteur n'obtient plus aucun espace de démonstration. */
  ouvrirEspace(_url: string) {
    this.synchroniser();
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
    this.vider();
    if (this.keycloak.authenticated) {
      void this.keycloak.logout({ redirectUri: window.location.origin + '/login' });
    } else {
      void this.router.navigateByUrl('/login');
    }
  }
  loginGoogle() {
    return this.keycloak.login({
      idpHint: 'google',
      redirectUri: window.location.origin + '/',
    });
  }


  private async rafraichir(secondes: number) {
    if (!this.keycloak.authenticated) return;
    try {
      if (await this.keycloak.updateToken(secondes)) this.synchroniser();
    } catch {
      this.vider(); // session expirée ou compte suspendu : refresh refusé par Keycloak
    }
  }

  private synchroniser() {
    const jeton = this.keycloak.tokenParsed as (Record<string, any> | undefined);
    const id = jeton?.['guidini_id'];
    const roles: string[] = jeton?.['realm_access']?.roles ?? [];
    const role = ROLES.find((r) => roles.includes(r));
    if (!this.keycloak.authenticated || !this.keycloak.token || !Number.isInteger(id) || !role) {
      this.vider();
      return;
    }
        this.token.set(this.keycloak.token);
    this.utilisateur.set({
      id, role, nom: jeton?.['family_name'], prenom: jeton?.['given_name'], email: jeton?.['email'],
    });
    void this.chargerDepuisMs1();   // <-- à ajouter
  }
    /** Lit nom, prénom et photo à jour dans MS1 (source de vérité), car le jeton peut être périmé. */
  private async chargerDepuisMs1() {
    const u = this.utilisateur();
    if (!u || !this.keycloak.token) return;
    const h = { Authorization: `Bearer ${this.keycloak.token}` };
    try {
      const r = await fetch('http://localhost:8080/api/utilisateurs/me', { headers: h });
      if (r.ok) {
        const m = await r.json();
        this.utilisateur.set({ ...u, nom: m.nom, prenom: m.prenom });
      }
      const p = await fetch(`http://localhost:8080/api/utilisateurs/${u.id}/photo`, { headers: h });
      if (p.ok) this.photo.set((await p.json()).photo ?? null);
    } catch { /* MS1 indisponible : on garde l'identité du jeton */ }
  }

  private vider() {
    clearInterval(this.actualisation);
    this.token.set(null);
    this.utilisateur.set(null);
    this.photo.set(null);
  }
}
