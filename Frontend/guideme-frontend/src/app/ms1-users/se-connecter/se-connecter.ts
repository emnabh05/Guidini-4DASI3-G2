import { Component, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router, RouterLink } from '@angular/router';
import { FormsModule, NgForm } from '@angular/forms';
import { Session } from '../session';

@Component({
  selector: 'app-se-connecter',
  imports: [FormsModule, RouterLink],
  templateUrl: './se-connecter.html',
  styleUrl: './se-connecter.scss',
})
export class SeConnecter {
  private router = inject(Router);
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);

  showPassword = false;
  submitted = false;
  message = '';
  connexionEnCours = false;

  login = { email: '', password: '', remember: false };

  onSubmit(form: NgForm) {
    this.submitted = true;
    if (form.invalid || this.connexionEnCours) return;
    this.connexionEnCours = true;
    this.message = '';
    const { email, password, remember } = this.login;
    this.http.post<{
      token: string;
      idUtilisateur: number;
      nom: string;
      prenom: string;
      email: string;
      role: 'TOURISTE' | 'PRESTATAIRE' | 'GUIDE' | 'CHAUFFEUR' | 'ADMIN';
    }>('/api/auth/login', { email, motDePasse: password }).subscribe({
      next: (res) => {
        this.session.connecter(res.token, remember, res);
        this.connexionEnCours = false;
        void this.router.navigateByUrl(res.role === 'GUIDE' || res.role === 'CHAUFFEUR' ? '/professionnel'
          : res.role === 'PRESTATAIRE' ? '/prestataire' : res.role === 'ADMIN' ? '/admin'
            : res.role === 'TOURISTE' ? '/touriste' : '/');
      },
      error: (erreur) => {
        this.connexionEnCours = false;
        this.message = erreur.status === 401 || erreur.status === 403
          ? 'Adresse e-mail ou mot de passe incorrect.'
          : 'Le service de connexion est indisponible.';
      },
    });
  }

  social(provider: 'google' | 'facebook') {
    // TODO: OAuth
    this.message = `Connexion avec ${provider} bientôt disponible`;
  }
}
