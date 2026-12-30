import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Session } from '../session';
import { ROLES_AVEC_DOCUMENTS } from '../mes-documents/documents';
import { DocumentsCompte } from './documents-compte';

/** Adresse de l'API Gateway (point d'entrée unique). */
const API_URL = '/api';

interface Reservation {
  idReservation: number;
  idClient: number;
  typeReservation: string;
  nombrePlaces: number;
  montantTotal: number;
  dateReservation: string;
  statut: string;
}

interface LigneHistorique {
  idUtilisateur: number;
  nom: string;
  prenom: string;
  email: string;
  role: string;
  statut: string;
  nombreReservations: number;
  derniereActivite: string | null;
  reservations: Reservation[];
}

interface HistoriqueAdmin {
  utilisateurs: LigneHistorique[];
  sourcesIndisponibles: string[];
}

@Component({
  selector: 'app-admin-historique',
  imports: [RouterLink, DatePipe, DecimalPipe, DocumentsCompte],
  templateUrl: './admin-historique.html',
  styleUrl: './admin-historique.scss',
})
export class AdminHistorique implements OnInit {
  private http = inject(HttpClient);
  private session = inject(Session);

  chargement = signal(true);
  erreur = signal('');
  donnees = signal<HistoriqueAdmin | null>(null);
  recherche = signal('');
  ouvert = signal<number | null>(null);

  lignes = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    const liste = this.donnees()?.utilisateurs ?? [];
    return q
      ? liste.filter((l) => `${l.prenom} ${l.nom} ${l.email} ${l.role}`.toLowerCase().includes(q))
      : liste;
  });

  ngOnInit() {
    this.charger();
  }

  charger() {
    this.chargement.set(true);
    this.erreur.set('');
const headers = new HttpHeaders({ Authorization: `Bearer ${this.session.token() ?? ''}` });    this.http.get<HistoriqueAdmin>(`${API_URL}/admin/historique`, { headers }).subscribe({
      next: (rep) => {
        this.donnees.set(rep);
        this.chargement.set(false);
      },
      error: (e) => {
        this.chargement.set(false);
        this.erreur.set(
          e.status === 0
            ? 'Serveur indisponible (la Gateway et MS1 sont-ils lancés ?)'
            : e.status === 401 || e.status === 403
              ? 'Accès réservé aux administrateurs connectés.'
              : "Erreur lors du chargement de l'historique.",
        );
      },
    });
  }

  basculer(id: number) {
    this.ouvert.set(this.ouvert() === id ? null : id);
  }
  aDocuments(role: string) {
    return ROLES_AVEC_DOCUMENTS.includes(role);
  }

  /** Affiche le nouveau statut d'un compte sans recharger la liste. */
  majStatut(id: number, statut: string) {
    this.donnees.update((d) => d && ({
      ...d,
      utilisateurs: d.utilisateurs.map((u) => u.idUtilisateur === id ? { ...u, statut } : u),
    }));
  }

  changer(l: LigneHistorique, statut: string) {
  this.http.patch<{ statut: string }>(`${API_URL}/admin/utilisateurs/${l.idUtilisateur}/statut`, { statut }).subscribe({
    next: (r) => this.majStatut(l.idUtilisateur, r.statut),
    error: (e) => this.erreur.set(e.error?.message || 'Échec de la modification du statut.'),
  });
}
}