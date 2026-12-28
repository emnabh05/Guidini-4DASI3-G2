import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormArray, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { startWith } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import { CatalogueStore } from '../ms2-produit-offreTouristique/admin/catalogue.store';
import { Produit, dureeLabel } from '../ms2-produit-offreTouristique/admin/catalogue.model';
import { Session } from '../ms1-users/session';
import { ReservationsApi } from './reservations-api';
import { nomComplet, participantsDistincts } from './validators/paiement.validators';

@Component({
  selector: 'app-reservation-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe, DatePipe, DecimalPipe],
  templateUrl: './reservation-page.html',
  styleUrl: './reservation-page.scss',
})
export class ReservationPage {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly catalogue = inject(CatalogueStore);
  private readonly session = inject(Session);
  private readonly api = inject(ReservationsApi);
  private readonly fb = inject(FormBuilder);

  readonly produitId = Number(this.route.snapshot.paramMap.get('produitId'));
  readonly produit = computed(() => this.catalogue.produit(this.produitId));
  readonly utilisateur = computed(() => this.session.connecte());
  readonly etape = signal(1);
  readonly disponibilite = signal<{ placesDisponibles: number; prixAdulte: number; prixEnfant: number } | null>(null);
  readonly chargement = signal(true);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  readonly datePrevue = computed(() => this.produit()?.datePrevue || null);
  readonly arrondiAccepte = signal(false);
  readonly acompte20 = signal(false);
  readonly montantInitial = computed(() => this.acompte20() ? Math.round(this.total() * 0.2 * 1000) / 1000 : this.total());
  readonly montantDon = computed(() => {
    if (!this.arrondiAccepte() || this.montantInitial() <= 0) return 0;
    const millieme = Math.round(this.montantInitial() * 1000);
    const montantCible = millieme % 1000 === 0 ? millieme + 1000 : Math.ceil(millieme / 1000) * 1000;
    return (montantCible - millieme) / 1000;
  });
  readonly montantAvecDon = computed(() => this.montantInitial() + this.montantDon());

  readonly form = this.fb.group({
    adultes: this.fb.nonNullable.control(1, [Validators.required, Validators.min(1)]),
    enfants: this.fb.nonNullable.control(0, [Validators.required, Validators.min(0)]),
    participants: this.fb.array([this.nouveauParticipant()], { validators: [participantsDistincts] }),
  });
  readonly participants = this.form.controls.participants;
  readonly adultes = toSignal(this.form.controls.adultes.valueChanges.pipe(startWith(this.form.controls.adultes.value)), { initialValue: 1 });
  readonly enfants = toSignal(this.form.controls.enfants.valueChanges.pipe(startWith(this.form.controls.enfants.value)), { initialValue: 0 });
  readonly nombrePlaces = computed(() => this.adultes() + this.enfants());
  readonly total = computed(() => {
    const tarifs = this.disponibilite();
    if (!tarifs) return 0;
    return this.adultes() * tarifs.prixAdulte + this.enfants() * tarifs.prixEnfant;
  });
  readonly placesRestantesApresChoix = computed(() => (this.disponibilite()?.placesDisponibles ?? 0) - this.nombrePlaces());

  constructor() {
    const nomPrincipal = this.nomVoyageur(0);
    if (nomPrincipal) this.participants.at(0).setValue(nomPrincipal);
    effect(() => {
      const nombre = this.nombrePlaces();
      while (this.participants.length < nombre) this.participants.push(this.nouveauParticipant());
      while (this.participants.length > nombre) this.participants.removeAt(this.participants.length - 1);
    });
    const produit = this.produit();
    if (!produit) {
      this.chargement.set(false);
      this.erreur.set('Cette expérience est introuvable ou n’est plus publiée.');
      return;
    }
    this.api.disponibilite('ACTIVITE', produit.idProduit).subscribe({
      next: (resultat) => {
        this.disponibilite.set({
          placesDisponibles: resultat.placesDisponibles,
          prixAdulte: Number(resultat.prixUnitaire ?? produit.prixAdulte ?? 0),
          prixEnfant: Number(resultat.prixEnfant ?? produit.prixEnfant ?? resultat.prixUnitaire ?? produit.prixAdulte ?? 0),
        });
        this.chargement.set(false);
      },
      error: () => {
        this.chargement.set(false);
        this.erreur.set('Impossible de vérifier les places. Réessaie dans un instant.');
      },
    });
  }

  modifierNombre(cle: 'adultes' | 'enfants', delta: number) {
    const controle = this.form.controls[cle];
    const suivant = Math.max(cle === 'adultes' ? 1 : 0, Math.min(20, controle.value + delta));
    if (suivant + this.form.controls[cle === 'adultes' ? 'enfants' : 'adultes'].value > (this.disponibilite()?.placesDisponibles ?? 20)) return;
    controle.setValue(suivant);
  }

  setNom(index: number, valeur: string) { this.participants.at(index).setValue(valeur); }

  nomInvalide(index: number) {
    const control = this.participants.at(index);
    return control.touched && control.invalid;
  }

  private nouveauParticipant() {
    return this.fb.nonNullable.control('', [Validators.required, nomComplet(2, 50)]);
  }

  continuer() {
    this.erreur.set('');
    if (this.etape() === 1) {
      this.form.markAllAsTouched();
      if (this.form.invalid) { this.erreur.set('Complète le nom de chaque voyageur.'); return; }
      if (this.nombrePlaces() > (this.disponibilite()?.placesDisponibles ?? 0)) { this.erreur.set('Il ne reste pas assez de places pour ce groupe.'); return; }
      this.etape.set(2);
      return;
    }
    this.creerReservation();
  }

  changerArrondi(accepte: boolean) { this.arrondiAccepte.set(accepte); }
  choisirAcompte(accepte: boolean) { this.acompte20.set(accepte); }

  retour() { this.etape.update((valeur) => Math.max(1, valeur - 1)); }

  private creerReservation() {
    const client = this.utilisateur();
    const produit = this.produit();
    if (!client || client.role !== 'TOURISTE') { this.session.login(`/touriste/reservation/${this.produitId}`); return; }
    if (!produit) { this.erreur.set('Cette expérience est introuvable.'); return; }
    this.envoi.set(true);
    this.erreur.set('');
    const date = this.datePrevue();
    const dateExperience = date ? `${date}T12:00:00` : null;
    this.api.creerReservation({
      idClient: client.id,
      typeReservation: 'ACTIVITE',
      idActivite: produit.idProduit,
      idOffre: null,
      nombrePlaces: this.nombrePlaces(),
      nombreAdultes: this.adultes(),
      nombreEnfants: this.enfants(),
      participants: this.participants.controls.map((controle) => controle.value.trim()),
      dateExperience,
    }).subscribe({
      next: (reservation) => {
        this.envoi.set(false);
        void this.router.navigate(['/touriste/paiement', reservation.idReservation], {
          queryParams: {
            ...(this.arrondiAccepte() ? { arrondi: 'true' } : {}),
            ...(this.acompte20() ? { acompte: '20' } : {}),
          },
        });
      },
      error: (e: unknown) => {
        this.envoi.set(false);
        this.erreur.set(e instanceof HttpErrorResponse && e.error?.detail ? e.error.detail : 'La réservation n’a pas pu être créée.');
      },
    });
  }

  nomVoyageur(index: number) {
    if (index === 0) {
      const u = this.utilisateur();
      return [u?.prenom, u?.nom].filter(Boolean).join(' ');
    }
    return '';
  }

  imageUrl(produit: Produit) { return produit.imagePrincipale || '/hero-accueil.jpg'; }
  duree(produit: Produit) { return dureeLabel(produit); }
}
