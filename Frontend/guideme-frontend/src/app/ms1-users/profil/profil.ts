import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Session } from '../session';
import { MesDocuments } from '../mes-documents/mes-documents';


const API = '/api/utilisateurs';

interface Moi {
  idUtilisateur: number;
  nom: string;
  prenom: string;
  email: string;
  telephone: string | null;
  role: string;
  statut: string;
}

type TypeProfil = 'touriste' | 'prestataire' | 'professionnel';

const LIBELLES: Record<string, string> = {
  TOURISTE: 'Touriste',
  PRESTATAIRE: 'Prestataire (Agence)',
  GUIDE: 'Guide touristique',
  CHAUFFEUR: 'Chauffeur',
  ADMIN: 'Administrateur',
};

@Component({
  selector: 'app-profil',
imports: [FormsModule, RouterLink, MesDocuments],  templateUrl: './profil.html',
  styleUrl: './profil.scss',
})
export class Profil implements OnInit {
  private http = inject(HttpClient);
  private session = inject(Session);

  chargement = signal(true);
  erreur = signal('');
  retour = signal<{ ok: boolean; texte: string } | null>(null);
  moi = signal<Moi | null>(null);
  /** Photo partagée avec la barre : elle y change en même temps que sur cette page. */
  photo = this.session.photo;
  accueil = computed(() => this.session.redirectionPour(this.session.utilisateur()?.role ?? ''));
  

  roleLibelle = computed(() => LIBELLES[this.moi()?.role ?? ''] ?? '');
  initiales = computed(() => {
    const m = this.moi();
    return m ? `${m.prenom?.[0] ?? ''}${m.nom?.[0] ?? ''}`.toUpperCase() : '';
  });
  typeProfil = computed<TypeProfil | null>(() => {
    switch (this.moi()?.role) {
      case 'TOURISTE': return 'touriste';
      case 'PRESTATAIRE': return 'prestataire';
      case 'GUIDE':
      case 'CHAUFFEUR': return 'professionnel';
      default: return null;
    }
  });

  identite = { prenom: '', nom: '', telephone: '' };
  touriste = { langue: 'fr', pays: '', preferences: '' };
  agence = { raisonSociale: '', matriculeFiscal: '', adresse: '', description: '' };
  pro = { description: '', disponibilite: 'DISPONIBLE', langues: '', experienceAns: null as number | null };
  profilExiste = false;

  ngOnInit() {
    this.http.get<Moi>(`${API}/me`).subscribe({
          next: (m) => {
        this.identite = { prenom: m.prenom, nom: m.nom, telephone: m.telephone ?? '' };
        this.moi.set(m);
        this.chargerProfil(m.idUtilisateur);
        this.chargerPhoto(m.idUtilisateur);
        this.chargement.set(false);
      },
      error: (e) => {
        this.chargement.set(false);
        this.erreur.set(e.status === 401 || e.status === 403
          ? 'Connectez-vous pour accéder à votre profil.'
          : 'Impossible de charger votre profil (MS1 et la Gateway sont-ils lancés ?).');
      },
    });
  }

  private urlProfil(id: number): string | null {
    switch (this.typeProfil()) {
      case 'touriste': return `${API}/${id}/profil-touriste`;
      case 'prestataire': return `${API}/${id}/prestataire`;
      case 'professionnel': return `${API}/${id}/profil-professionnel`;
      default: return null;
    }
  }

  private chargerProfil(id: number) {
    const url = this.urlProfil(id);
    if (!url) return;
    this.http.get<any>(url).subscribe({
      next: (p) => {
        this.profilExiste = true;
        if (this.typeProfil() === 'touriste') {
          this.touriste = { langue: p.langue ?? 'fr', pays: p.pays ?? '', preferences: p.preferences ?? '' };
        } else if (this.typeProfil() === 'prestataire') {
          this.agence = {
            raisonSociale: p.raisonSociale ?? '', matriculeFiscal: p.matriculeFiscal ?? '',
            adresse: p.adresse ?? '', description: p.description ?? '',
          };
        } else {
          this.pro = {
            description: p.description ?? '', disponibilite: p.disponibilite ?? 'DISPONIBLE',
            langues: p.langues ?? '', experienceAns: p.experienceAns ?? null,
          };
        }
        this.moi.update((m) => (m ? { ...m } : m)); // force le rafraichissement
      },
      error: (e) => {
        if (e.status !== 404) this.signaler(false, 'Impossible de charger les informations de votre profil.');
      },
    });
  }

  private chargerPhoto(id: number) {
    this.http.get<{ photo: string | null }>(`${API}/${id}/photo`).subscribe({
      next: (r) => this.session.majPhoto(id, r.photo),
      error: () => this.session.majPhoto(id, null),
    });
  }

  private signaler(ok: boolean, texte: string) {
    this.retour.set({ ok, texte });
    setTimeout(() => this.retour.set(null), 4000);
  }

  private messageErreur(e: any, defaut: string): string {
    return e.status === 0 ? 'Serveur indisponible.' : (e.error?.message || defaut);
  }

  enregistrerIdentite() {
    const m = this.moi();
    if (!m) return;
    const tel = this.identite.telephone.trim();
    this.http.put<Moi>(`${API}/${m.idUtilisateur}`, {
      nom: this.identite.nom.trim(),
      prenom: this.identite.prenom.trim(),
      email: m.email,
      telephone: tel || null,
      role: m.role,
    }).subscribe({
      next: (u) => {
        if (this.session.utilisateur()?.id === m.idUtilisateur) this.session.majIdentite(u.prenom, u.nom);
        this.moi.set({ ...m, nom: u.nom, prenom: u.prenom, telephone: u.telephone });
        this.signaler(true, 'Informations personnelles enregistrées ✓');
      },
      error: (e) => this.signaler(false, this.messageErreur(e, "Échec de l'enregistrement.")),
    });
  }

  enregistrerProfil() {
    const m = this.moi();
    const url = m ? this.urlProfil(m.idUtilisateur) : null;
    if (!m || !url) return;
    const corps = this.typeProfil() === 'touriste' ? this.touriste
      : this.typeProfil() === 'prestataire' ? this.agence : this.pro;
    const requete = this.profilExiste ? this.http.put(url, corps) : this.http.post(url, corps);
    requete.subscribe({
      next: () => {
        this.profilExiste = true;
        this.signaler(true, 'Profil enregistré ✓');
      },
      error: (e) => this.signaler(false, this.messageErreur(e, "Échec de l'enregistrement du profil.")),
    });
  }

  async choisirPhoto(evenement: Event) {
    const m = this.moi();
    const entree = evenement.target as HTMLInputElement;
    const fichier = entree.files?.[0];
    entree.value = '';
    if (!m || !fichier) return;
    if (!fichier.type.startsWith('image/')) {
      this.signaler(false, 'Choisissez une image (JPG, PNG...).');
      return;
    }
    try {
      const reduite = await this.reduire(fichier, 256);
      this.http.put<{ photo: string }>(`${API}/${m.idUtilisateur}/photo`, { photo: reduite }).subscribe({
        next: (r) => {
          this.session.majPhoto(m.idUtilisateur, r.photo);
          this.signaler(true, 'Photo de profil mise à jour ✓');
        },
        error: (e) => this.signaler(false, this.messageErreur(e, "Échec de l'envoi de la photo.")),
      });
    } catch {
      this.signaler(false, 'Image illisible.');
    }
  }

  supprimerPhoto() {
    const m = this.moi();
    if (!m) return;
    this.http.delete(`${API}/${m.idUtilisateur}/photo`).subscribe({
      next: () => {
        this.session.majPhoto(m.idUtilisateur, null);
        this.signaler(true, 'Photo supprimée ✓');
      },
      error: (e) => this.signaler(false, this.messageErreur(e, 'Échec de la suppression.')),
    });
  }

  /** Redimensionne l'image (256 px max) pour garder une photo légère (quelques dizaines de Ko). */
  private reduire(fichier: File, max: number): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(fichier);
      img.onload = () => {
        const ratio = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * ratio);
        canvas.height = Math.round(img.height * ratio);
        canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error('image'));
      };
      img.src = url;
    });
  }
}