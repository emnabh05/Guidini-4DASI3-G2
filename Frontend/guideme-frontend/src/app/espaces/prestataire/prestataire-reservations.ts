import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Session } from '../../ms1-users/session';
import { ReservationsApi, ReservationResponse } from '../../ms3-reservations-payments/reservations-api';
import { CatalogueStore } from '../../ms2-produit-offreTouristique/admin/catalogue.store';
import { ctxPrestataire } from '../../ms2-produit-offreTouristique/admin/catalogue.context';
import { NavbarPrestataire } from '../../ms4-missions-offers/espace-prestataire/navbar-prestataire';

@Component({
  selector: 'app-prestataire-reservations',
  standalone: true,
  imports: [NavbarPrestataire, RouterLink, CurrencyPipe, DatePipe],
  templateUrl: './prestataire-reservations.html',
  styleUrl: './prestataire-reservations.scss',
})
export class PrestataireReservations {
  private readonly api = inject(ReservationsApi);
  private readonly catalogue = inject(CatalogueStore);
  private readonly ctx = ctxPrestataire(inject(Session));
  readonly agency = this.ctx.proprietaire;
  readonly reservations = signal<ReservationResponse[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal('');

  constructor() {
    this.api.listerPourPrestataire().subscribe({
      next: (resultat) => { this.reservations.set(resultat); this.chargement.set(false); },
      error: () => { this.erreur.set('Impossible de charger les réservations de votre agence. Vérifiez votre connexion puis réessayez.'); this.chargement.set(false); },
    });
  }

  titre(reservation: ReservationResponse) {
    if (reservation.idOffre != null) {
      return this.catalogue.offres().find((offre) => offre.idOffre === reservation.idOffre)?.titre || `Offre #${reservation.idOffre}`;
    }
    return this.catalogue.produit(reservation.idActivite ?? -1)?.titre || `Activité #${reservation.idActivite}`;
  }

  statut(reservation: ReservationResponse) {
    return reservation.statut === 'CONFIRMEE' ? 'Confirmée'
      : reservation.statut === 'EN_ATTENTE_PAIEMENT' ? 'En attente de paiement'
        : reservation.statut === 'ANNULEE' ? 'Annulée' : 'Expirée';
  }

  statutPaiement(reservation: ReservationResponse) {
    switch (reservation.statutPaiement) {
      case 'VALIDE': return 'Payé';
      case 'REMBOURSE': return 'Remboursé';
      case 'ECHOUE': return 'Échec';
      case 'EN_ATTENTE': return 'En attente';
      default: return '—';
    }
  }

  modePaiement(reservation: ReservationResponse) {
    switch (reservation.modePaiement) {
      case 'CARTE_BANCAIRE': return 'Carte bancaire';
      case 'PAYPAL': return 'PayPal';
      case 'ESPECES': return 'Espèces';
      default: return '—';
    }
  }

  participantsVisibles(reservation: ReservationResponse) {
    return (reservation.participants ?? []).map((nom) => nom.trim()).filter(Boolean);
  }

  recharger() { window.location.reload(); }
}
