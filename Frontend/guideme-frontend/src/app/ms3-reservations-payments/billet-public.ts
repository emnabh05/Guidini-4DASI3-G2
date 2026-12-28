import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import QRCode from 'qrcode';
import { CatalogueStore } from '../ms2-produit-offreTouristique/admin/catalogue.store';
import { BilletPublicResponse, ReservationsApi } from './reservations-api';

@Component({
  selector: 'app-billet-public',
  standalone: true,
  imports: [DatePipe, DecimalPipe, RouterLink],
  templateUrl: './billet-public.html',
  styleUrl: './billet-public.scss',
})
export class BilletPublic {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ReservationsApi);
  private readonly catalogue = inject(CatalogueStore);
  readonly billet = signal<BilletPublicResponse | null>(null);
  readonly chargement = signal(true);
  readonly erreur = signal(false);
  readonly qrImage = signal('');

  constructor() {
    const jeton = this.route.snapshot.paramMap.get('jeton') || '';
    if (!this.catalogue.produits().length && !this.catalogue.offres().length) void this.catalogue.charger();
    this.api.billetPublic(jeton).subscribe({
      next: (billet) => {
        this.billet.set(billet);
        void QRCode.toDataURL(`${window.location.origin}/billet/${encodeURIComponent(jeton)}`, { width: 180, margin: 1 })
          .then((image) => this.qrImage.set(image)).catch(() => undefined);
        this.chargement.set(false);
      },
      error: () => { this.erreur.set(true); this.chargement.set(false); },
    });
  }

  titre(billet: BilletPublicResponse) {
    if (billet.typeReservation === 'OFFRE') return this.catalogue.offre(billet.idOffre || 0)?.titre || 'Votre offre Guidini';
    return this.catalogue.produit(billet.idActivite || 0)?.titre || 'Votre expérience en Tunisie';
  }

  imprimer() { window.print(); }
}
