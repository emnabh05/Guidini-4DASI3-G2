import { Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule, NgForm } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { LoginReponse, Session } from '../session';

/** Adresse de l'API Gateway (point d'entrée unique). */
const API_URL = 'http://localhost:8080/api';

@Component({
  selector: 'app-se-connecter',
  imports: [FormsModule, RouterLink],
  templateUrl: './se-connecter.html',
  styleUrl: './se-connecter.scss',
})
export class SeConnecter {
  private router = inject(Router);
  private http = inject(HttpClient);
  private session = inject(Session);

  showPassword = false;
  submitted = false;
  envoi = false;
  message = '';
  erreur = '';

  login = { email: '', password: '', remember: false };

  onSubmit(form: NgForm) {
    this.submitted = true;
    this.message = '';
    this.erreur = '';
    if (form.invalid) return;

    this.envoi = true;
    this.http.post<LoginReponse>(`${API_URL}/auth/login`, {
      email: this.login.email.trim(),
      motDePasse: this.login.password,
    }).subscribe({
      next: (rep) => {
        this.envoi = false;
        this.session.connecter(rep);
        this.message = 'Connexion réussie ✓';
        this.router.navigateByUrl(this.session.redirectionPour(rep.role));
      },
      error: (e) => {
        this.envoi = false;
        this.erreur = e.status === 0
          ? 'Serveur indisponible (la Gateway et MS1 sont-ils lancés ?)'
          : e.status === 401
            ? 'Email ou mot de passe incorrect.'
            : (e.error?.message ?? 'Erreur lors de la connexion.');
      },
    });
  }

  social(provider: 'google' | 'facebook') {
    // TODO: OAuth
    this.message = `Connexion avec ${provider} bientôt disponible`;
  }
}