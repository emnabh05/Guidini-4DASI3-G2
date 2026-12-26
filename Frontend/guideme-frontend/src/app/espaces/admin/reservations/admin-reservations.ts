import { Component, computed, inject, signal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { catchError, of } from 'rxjs';
import { CatalogueStore } from '../../../ms2-produit-offreTouristique/admin/catalogue.store';
import { ReservationResponse } from '../../../ms3-reservations-payments/reservations-api';

interface Client { idUtilisateur: number; nom: string; prenom: string; email: string }

const STATUTS: Record<ReservationResponse['statut'], { label: string; cls: string }> = {
  CONFIRMEE: { label: 'Confirmée', cls: 'PUBLIEE' },
  EN_ATTENTE_PAIEMENT: { label: 'En attente de paiement', cls: 'EN_ATTENTE' },
  ANNULEE: { label: 'Annulée', cls: 'REFUSEE' },
  EXPIREE: { label: 'Expirée', cls: 'ARCHIVEE' },
};

/** Toutes les réservations (MS3), en lecture seule, avec le client (MS1) et l'expérience (MS2). */
@Component({
  selector: 'app-admin-reservations',
  imports: [CurrencyPipe, DatePipe],
  templateUrl: './admin-reservations.html',
})
export class AdminReservations {
  private readonly http = inject(HttpClient);
  private readonly store = inject(CatalogueStore);
  private readonly reservations = signal<ReservationResponse[]>([]);
  private readonly clients = signal<Client[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal(false);
  readonly recherche = signal('');

  readonly lignes = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    return this.reservations().map((r) => {
      const c = this.clients().find((x) => x.idUtilisateur === r.idClient);
      const titre = r.idOffre != null ? this.store.offres().find((o) => o.idOffre === r.idOffre)?.titre
        : r.idActivite != null ? this.store.produit(r.idActivite)?.titre : undefined;
      return {
        r, client: c ? `${c.prenom} ${c.nom}` : `Client n°${r.idClient}`, email: c?.email ?? '',
        titre: titre ?? (r.idOffre != null ? `Offre n°${r.idOffre}` : `Produit n°${r.idActivite}`), statut: STATUTS[r.statut],
      };
    }).filter((l) => !q || `${l.r.numeroReservation} ${l.client} ${l.email} ${l.titre} ${l.statut.label}`.toLowerCase().includes(q))
      .sort((a, b) => b.r.dateReservation.localeCompare(a.r.dateReservation));
  });

  constructor() {
    this.charger();
    this.http.get<Client[]>('/api/utilisateurs').pipe(catchError(() => of([]))).subscribe((c) => this.clients.set(c));
  }

  charger() {
    this.chargement.set(true);
    this.erreur.set(false);
    this.http.get<ReservationResponse[]>('/api/reservations').subscribe({
      next: (r) => { this.reservations.set(r); this.chargement.set(false); },
      error: () => { this.erreur.set(true); this.chargement.set(false); },
    });
  }
}
