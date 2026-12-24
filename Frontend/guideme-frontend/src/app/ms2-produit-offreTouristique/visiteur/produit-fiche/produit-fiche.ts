import { Component, computed, inject, input, linkedSignal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DomSanitizer } from '@angular/platform-browser';
import { dureeLabel } from '../../admin/catalogue.model';
import { CatalogueStore, trierEtapes } from '../../admin/catalogue.store';
import { offreVisible, produitVisible, espace } from '../catalogue-public';
import { CarteLieux, PointCarte, lienItineraire } from '../../carte/carte-lieux';
import { ReservationDialog } from '../../../ms3-reservations-payments/reservation-dialog';

/** /catalogue/produits/:id : fiche publique (produits publiés seulement). */
@Component({
  selector: 'app-produit-fiche',
  imports: [RouterLink, ReservationDialog, CarteLieux],
  templateUrl: './produit-fiche.html',
  styleUrls: ['./fiche.scss', './produit-fiche.scss'],
})
export class ProduitFiche {
  private readonly store = inject(CatalogueStore);
  private readonly sanitizer = inject(DomSanitizer);
  readonly base = espace(inject(Router).currentNavigation()?.finalUrl?.toString() ?? inject(Router).url);
  readonly id = input.required<string>();

  readonly p = computed(() => {
    const p = this.store.produit(Number(this.id()));
    return produitVisible(p) ? p : undefined;
  });

  readonly duree = computed(() => (this.p() ? dureeLabel(this.p()!) : ''));

  /** Étapes dans l'ordre du programme. */
  readonly etapes = computed(() => trierEtapes(this.p()?.etapes ?? []));

  /** Étape mise en avant sur la carte (null : tout le parcours). Remis à zéro d'un produit à l'autre. */
  readonly choisi = linkedSignal({ source: () => this.id(), computation: (): number | null => null });
  readonly itineraire = lienItineraire;

  /** Activité : son point. Circuit : les étapes placées, numérotées comme dans le programme. */
  readonly points = computed<PointCarte[]>(() => {
    const p = this.p();
    if (!p) return [];
    if (p.categorie === 'CIRCUIT') {
      return this.etapes().flatMap((e, i) => e.latitude == null || e.longitude == null ? []
        : [{ latitude: e.latitude, longitude: e.longitude, titre: e.lieu, sousTitre: `Jour ${e.numeroJour}`, numero: i + 1 }]);
    }
    if (p.latitude == null || p.longitude == null) return [];
    return [{ latitude: p.latitude, longitude: p.longitude, titre: p.pointRendezVous || p.titre, sousTitre: p.adresse || p.destination }];
  });

  /** Rang du marqueur de l'étape choisie, s'il est placé. */
  readonly centre = computed(() => {
    const choisi = this.choisi();
    const rang = choisi === null ? -1 : this.points().findIndex((point) => point.numero === choisi + 1);
    return rang < 0 ? null : rang;
  });

  /** Sans point placé : les lieux écrits, un par étape pour un circuit (sans répétition consécutive). */
  readonly lieuxApproches = computed(() => {
    const p = this.p();
    if (!p) return [];
    const etapes = p.categorie === 'CIRCUIT' ? trierEtapes(p.etapes).map((e) => e.lieu.trim()) : [];
    const lieux = etapes.filter((lieu, i) => lieu && lieu.toLowerCase() !== etapes[i - 1]?.toLowerCase());
    if (lieux.length) return lieux;
    return [[p.adresse || p.pointRendezVous || p.lieuDepart, p.destination].filter(Boolean).join(', ')];
  });

  /** Étape choisie : elle seule. Sinon Google Maps trace l'itinéraire d'un lieu à l'autre. */
  private readonly requeteCarte = computed(() => {
    const choisi = this.choisi();
    const lieux = choisi === null ? this.lieuxApproches() : [this.etapes()[choisi].lieu];
    const [depart, ...suite] = lieux.map((lieu) => encodeURIComponent(`${lieu}, Tunisie`));
    return suite.length ? `saddr=${depart}&daddr=${suite.join('+to:')}` : `q=${depart}&z=11`;
  });
  readonly lienApproche = computed(() => `https://www.google.com/maps?${this.requeteCarte()}`);
  /** Adresse de confiance : domaine fixe, et les textes saisis sont encodés. */
  readonly carteApprochee = computed(() => this.sanitizer.bypassSecurityTrustResourceUrl(`${this.lienApproche()}&hl=fr&output=embed`));

  choisir(i: number) {
    this.choisi.set(this.choisi() === i ? null : i);
    document.querySelector('app-carte-lieux, .carte-approchee')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  aller(section: string) {
    document.getElementById(section)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  readonly offres = computed(() => this.store.offres().filter((o) => offreVisible(o) && o.produitIds.includes(Number(this.id()))));
}
