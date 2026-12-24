import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule, NgForm } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Session } from '../session';
import { RecaptchaModule } from 'ng-recaptcha-2';

@Component({
  selector: 'app-signup',
imports: [FormsModule, RouterLink, RecaptchaModule],
  templateUrl: './signup.html',
  styleUrl: './signup.scss',
  
})
export class Signup {
  private router = inject(Router);
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
    private readonly session = inject(Session);   
captchaToken: string | null = null;
readonly siteKey = '6LcbAlAuAAAAAOA4EBKt_dhYfbu911kTjs85EyjM';
onCaptcha(token: string | null) { this.captchaToken = token; }
  erreur = '';
  envoi = false;
  showPassword = false;
  showConfirm = false;
  submitted = false;
  message = '';

  roles = [
    { id: 'touriste', label: 'Touriste', sub: '(Client)', paths: ['M12 12a4 4 0 100-8 4 4 0 000 8z', 'M4 21c0-4.5 3.6-7 8-7s8 2.5 8 7'] },
    { id: 'prestataire', label: 'Prestataire', sub: '(Agence)', paths: ['M4 9l1.5-5h13L20 9', 'M4 9a2.7 2.7 0 005.3 0 2.7 2.7 0 005.4 0A2.7 2.7 0 0020 9', 'M5 12v8h14v-8', 'M10 20v-5h4v5'] },
    { id: 'guide', label: 'Guide', sub: 'touristique', paths: ['M9 8a3 3 0 100-6 3 3 0 000 6z', 'M3 21v-6a6 6 0 0112 0v6', 'M17 3v8M17 3l4 2-4 2'] },
    { id: 'chauffeur', label: 'Chauffeur', sub: '', paths: ['M5 16l1.5-5A2 2 0 018.4 9.5h7.2a2 2 0 011.9 1.5L19 16', 'M3 16h18v3H3z', 'M6 19v2M18 19v2', 'M7 13h.01M17 13h.01'] },
  ];

  interetsDispo = ['Culture', 'Nature', 'Aventure', 'Mer & Plage', 'Gastronomie', 'Excursions'];
  languesDispo = [
    { code: 'fr', label: 'Français' }, { code: 'ar', label: 'Arabe' }, { code: 'en', label: 'Anglais' },
    { code: 'de', label: 'Allemand' }, { code: 'it', label: 'Italien' }, { code: 'es', label: 'Espagnol' },
  ];

  form = {
    role: 'touriste', firstName: '', lastName: '', email: '', dial: '+216', phone: '',
    password: '', confirm: '', terms: false,
    // Touriste
    pays: '', langue: 'fr', interets: [] as string[],
    // Prestataire (agence)
    raisonSociale: '', matriculeFiscal: '', adresse: '', descriptionAgence: '',
    // Guide / Chauffeur
    description: '', langues: [] as string[], experienceAns: null as number | null, disponibilite: 'DISPONIBLE',
  };

  get passwordsMatch() { return this.form.password === this.form.confirm; }
  get estProfessionnel() { return this.form.role === 'guide' || this.form.role === 'chauffeur'; }
  get agenceInvalide() { return this.form.role === 'prestataire' && !this.form.raisonSociale.trim(); }

  basculer(liste: string[], valeur: string) {
    const i = liste.indexOf(valeur);
    if (i >= 0) liste.splice(i, 1); else liste.push(valeur);
  }

  /** Profil propre au rôle choisi (même noms que les DTO de MS1). */
  private profilPourRole(): Record<string, unknown> {
    const v = (s: string) => s.trim() || null;
    switch (this.form.role) {
      case 'touriste':
        return { profilTouriste: {
          pays: v(this.form.pays),
          langue: this.form.langue,
          preferences: this.form.interets.join(', ') || null,
        } };
      case 'prestataire':
        return { prestataire: {
          raisonSociale: this.form.raisonSociale.trim(),
          matriculeFiscal: v(this.form.matriculeFiscal),
          adresse: v(this.form.adresse),
          description: v(this.form.descriptionAgence),
        } };
      default: // guide, chauffeur
        return { profilProfessionnel: {
          description: v(this.form.description),
          disponibilite: this.form.disponibilite,
          langues: this.form.langues.join(',') || null,
          experienceAns: typeof this.form.experienceAns === 'number' ? this.form.experienceAns : null,
        } };
    }
  }
  loginGoogle() {
    this.session.loginGoogle();
  }
  onSubmit(f: NgForm) {
    this.submitted = true;
    this.message = '';
    this.erreur = '';
    if (f.invalid || !this.passwordsMatch || !this.form.terms || this.agenceInvalide) return;
if (!this.captchaToken) { this.erreur = 'Merci de confirmer que vous n\'êtes pas un robot.'; return; }
// dans body :
captchaToken: this.captchaToken
    const phone = this.form.phone.trim();
    const body = {
      nom: this.form.lastName.trim(),
      prenom: this.form.firstName.trim(),
      email: this.form.email.trim(),
      telephone: phone ? this.form.dial + phone : null,
      motDePasse: this.form.password,
      role: this.form.role.toUpperCase(),
      ...this.profilPourRole(),
    };

    this.envoi = true;
    this.http.post<any>('http://localhost:8080/api/utilisateurs', body).subscribe({
      next: (u) => {
        this.envoi = false;
        this.message = u.statut === 'ACTIF'
          ? 'Compte créé avec succès ✓'
          : 'Compte créé ✓ En attente de validation de vos documents';
        this.cdr.markForCheck();
        setTimeout(() => this.router.navigateByUrl('/login'), 1800);
      },
      error: (e) => {
        this.envoi = false;
        const detail = e.error?.message ?? Object.values(e.error?.errors ?? {}).join(' / ');
        this.erreur = e.status === 0
          ? 'Serveur indisponible (la Gateway et MS1 sont-ils lancés ?)'
          : (detail || "Erreur lors de l'inscription");
        this.cdr.markForCheck();
      },
    });
  }
}