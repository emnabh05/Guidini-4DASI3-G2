import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import QRCode from 'qrcode';
import { finalize } from 'rxjs';
import { CatalogueStore } from '../ms2-produit-offreTouristique/admin/catalogue.store';
import { Session } from '../ms1-users/session';
import { ModePaiement, PaiementResponse, ReservationResponse, ReservationsApi } from './reservations-api';
import { ouvrirRecuImprimable } from './recu-imprimable';
import { codeSecure, cryptogrammeCarte, expirationCarte, nomComplet, numeroCarte } from './validators/paiement.validators';

type EcranPaiement = 'chargement' | 'choix' | 'securite' | 'resultat' | 'expire';

@Component({
  selector: 'app-paiement-page',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe, DatePipe],
  templateUrl: './paiement-page.html',
  styleUrl: './paiement-page.scss',
})
export class PaiementPage implements OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(ReservationsApi);
  private readonly session = inject(Session);
  private readonly catalogue = inject(CatalogueStore);
  private readonly fb = inject(FormBuilder);
  private intervalle?: number;
  private delaiPaypal?: number;
  private intervalleCode?: number;

  readonly reservationId = Number(this.route.snapshot.paramMap.get('reservationId'));
  readonly reservation = signal<ReservationResponse | null>(null);
  readonly paiement = signal<PaiementResponse | null>(null);
  readonly ecran = signal<EcranPaiement>('chargement');
  readonly mode = signal<ModePaiement>('CARTE_BANCAIRE');
  readonly envoi = signal(false);
  readonly retourneCarte = signal(false);
  readonly erreur = signal('');
  readonly secondesRestantes = signal(15 * 60);
  readonly codeDemo = signal(this.genererCodeDemo());
  readonly codeEntre = signal('');
  readonly essaisCode = signal(0);
  readonly secondesCodeRestantes = signal(300);
  readonly secondesAvantRenvoi = signal(0);
  readonly qrImage = signal('');
  readonly marque = computed(() => {
    const numero = this.form.controls.numero.value.replace(/\D/g, '');
    if (numero.startsWith('4')) return 'VISA';
    if (/^(5[1-5]|2[2-7])/.test(numero)) return 'MASTERCARD';
    return 'CARTE';
  });
  readonly nomClient = computed(() => {
    const utilisateur = this.session.connecte();
    return [utilisateur?.prenom, utilisateur?.nom].filter(Boolean).join(' ') || 'Voyageur Guidini';
  });
  readonly form = this.fb.nonNullable.group({
    titulaire: ['', [Validators.required, nomComplet(2, 26)]],
    numero: ['', [Validators.required, numeroCarte()]],
    expiration: ['', [Validators.required, expirationCarte()]],
    cryptogramme: ['', [Validators.required, cryptogrammeCarte]],
  });
  readonly reservationProduit = computed(() => {
    const reservation = this.reservation();
    return reservation?.idActivite ? this.catalogue.produit(reservation.idActivite) : undefined;
  });
  readonly titreExperience = computed(() => this.reservationProduit()?.titre || 'Votre expérience Guidini');

  constructor() {
    this.api.reservation(this.reservationId).subscribe({
      next: (reservation) => {
        this.reservation.set(reservation);
        const expiration = reservation.dateExpiration ? Date.parse(reservation.dateExpiration) : Date.now() + 15 * 60_000;
        if (!Number.isFinite(expiration) || expiration <= Date.now() || reservation.statut !== 'EN_ATTENTE_PAIEMENT') {
          this.ecran.set(reservation.statut === 'EXPIREE' || expiration <= Date.now() ? 'expire' : 'resultat');
          if (reservation.statut === 'CONFIRMEE') void this.creerQr(reservation.numeroReservation);
          return;
        }
        this.secondesRestantes.set(Math.ceil((expiration - Date.now()) / 1000));
        this.form.controls.titulaire.setValue([this.session.connecte()?.prenom, this.session.connecte()?.nom].filter(Boolean).join(' '));
        this.ecran.set('choix');
        this.intervalle = window.setInterval(() => {
          const restant = Math.max(0, Math.ceil((expiration - Date.now()) / 1000));
          this.secondesRestantes.set(restant);
          if (restant === 0) { this.ecran.set('expire'); if (this.intervalle) window.clearInterval(this.intervalle); }
        }, 1000);
      },
      error: () => { this.erreur.set('Impossible de charger cette réservation.'); this.ecran.set('resultat'); },
    });
  }

  choisirMode(mode: ModePaiement) { this.mode.set(mode); this.erreur.set(''); }

  get tempsRestant() {
    const secondes = this.secondesRestantes();
    return `${String(Math.floor(secondes / 60)).padStart(2, '0')}:${String(secondes % 60).padStart(2, '0')}`;
  }

  formaterNumero() {
    const champ = document.activeElement as HTMLInputElement | null;
    const chiffresAvantCurseur = champ?.selectionStart == null ? 0
      : champ.value.slice(0, champ.selectionStart).replace(/\D/g, '').length;
    const chiffres = this.form.controls.numero.value.replace(/\D/g, '').slice(0, 19);
    const formate = chiffres.replace(/(.{4})/g, '$1 ').trim();
    this.form.controls.numero.setValue(formate, { emitEvent: true });
    if (champ) {
      const avant = formate.slice(0, formate.length).match(/\d/g)?.length ?? 0;
      const positionChiffres = Math.min(chiffresAvantCurseur, avant);
      let position = 0;
      let vus = 0;
      while (position < formate.length && vus < positionChiffres) { if (/\d/.test(formate[position])) vus++; position++; }
      if (position > 0 && position < formate.length && formate[position - 1] !== ' ' && formate[position] === ' ') position++;
      requestAnimationFrame(() => champ.setSelectionRange(position, position));
    }
  }

  formaterExpiration() {
    const chiffres = this.form.controls.expiration.value.replace(/\D/g, '').slice(0, 4);
    this.form.controls.expiration.setValue(chiffres.length > 2 ? `${chiffres.slice(0, 2)}/${chiffres.slice(2)}` : chiffres);
  }

  filtrerCryptogramme() {
    this.form.controls.cryptogramme.setValue(this.form.controls.cryptogramme.value.replace(/\D/g, '').slice(0, 3));
  }

  normaliserTitulaire() {
    const controle = this.form.controls.titulaire;
    controle.setValue(controle.value.trim().replace(/\s+/g, ' ').toLocaleUpperCase('fr'));
  }

  erreurChamp(champ: 'titulaire' | 'numero' | 'expiration' | 'cryptogramme') {
    const controle = this.form.controls[champ];
    if (!controle.touched || controle.valid) return '';
    if (controle.hasError('required')) return champ === 'titulaire' ? 'Nom obligatoire' : champ === 'numero' ? 'Numéro de carte obligatoire' : champ === 'expiration' ? 'Date d’expiration obligatoire' : 'Cryptogramme obligatoire';
    if (champ === 'titulaire') {
      if (controle.hasError('longueurNom')) return 'Le nom doit contenir de 2 à 26 caractères.';
      return 'Indiquez un prénom et un nom, avec lettres, espaces, tiret ou apostrophe.';
    }
    if (champ === 'numero') {
      if (controle.hasError('repetitionCarte')) return 'Ce numéro de carte est invalide.';
      if (controle.hasError('marqueCarte')) return 'Seules les cartes Visa et Mastercard sont acceptées.';
      if (controle.hasError('longueurCarte')) return `Numéro incomplet (${controle.getError('longueurCarte')} chiffres attendus).`;
      if (controle.hasError('luhnCarte')) return 'Numéro de carte invalide.';
      return 'Entre uniquement les chiffres de la carte.';
    }
    if (champ === 'expiration') {
      if (controle.hasError('carteExpiree')) return 'Carte expirée.';
      if (controle.hasError('expirationLointaine')) return 'Date d’expiration invalide (maximum 10 ans).';
      return 'Format attendu : MM/AA, avec un mois entre 01 et 12.';
    }
    return '3 chiffres attendus.';
  }

  commencerPaiement() {
    this.erreur.set('');
    if (this.secondesRestantes() <= 0) { this.ecran.set('expire'); return; }
    if (this.mode() === 'ESPECES') { this.envoyerPaiement(); return; }
    if (this.mode() === 'PAYPAL') {
      this.envoi.set(true);
      this.delaiPaypal = window.setTimeout(() => { this.envoi.set(false); this.envoyerPaiement(); }, 1100);
      return;
    }
    this.form.markAllAsTouched();
    if (this.form.invalid) {
      this.erreur.set('Corrige les champs signalés avant de continuer.');
      document.querySelector<HTMLInputElement>('.card-form .ng-invalid')?.focus();
      return;
    }
    const numero = this.form.controls.numero.value.replace(/\D/g, '');
    this.codeEntre.set('');
    this.essaisCode.set(0);
    this.secondesCodeRestantes.set(300);
    this.secondesAvantRenvoi.set(30);
    this.lancerHorlogeCode();
    this.ecran.set('securite');
  }

  verifierCode() {
    if (this.secondesCodeRestantes() <= 0) { this.erreur.set('Le code a expiré. Demande un nouveau code.'); return; }
    if (this.codeEntre().length !== 6) { this.erreur.set('Saisis les 6 caractères du code.'); return; }
    if (this.codeEntre() !== this.codeDemo()) {
      const essais = this.essaisCode() + 1;
      this.essaisCode.set(essais);
      this.codeEntre.set('');
      if (essais >= 3) {
        this.arreterHorlogeCode();
        this.envoyerPaiement(true);
      } else this.erreur.set(`Code incorrect. Il reste ${3 - essais} essai(s).`);
      return;
    }
    this.arreterHorlogeCode();
    this.envoyerPaiement();
  }

  saisirCode(index: number, event: Event) {
    const cible = event.target as HTMLInputElement;
    const chiffres = cible.value.toLocaleUpperCase('fr').replace(/[^A-Z0-9]/g, '').slice(0, 6);
    const avant = this.codeEntre();
    const prochain = chiffres.length > 1 ? chiffres : `${avant.slice(0, index)}${chiffres}${avant.slice(index + 1)}`;
    const code = prochain.slice(0, 6);
    this.codeEntre.set(code);
    if (chiffres.length > 1) cible.value = code[index] ?? '';
    if (chiffres && index < 5) document.getElementById(`code-secure-${index + 1}`)?.focus();
  }

  naviguerCode(index: number, event: KeyboardEvent) {
    const cible = event.target as HTMLInputElement;
    if (event.key === 'Backspace' && !cible.value && index > 0) document.getElementById(`code-secure-${index - 1}`)?.focus();
    if (event.key === 'ArrowLeft' && index > 0) document.getElementById(`code-secure-${index - 1}`)?.focus();
    if (event.key === 'ArrowRight' && index < 5) document.getElementById(`code-secure-${index + 1}`)?.focus();
  }

  renvoyerCode() {
    if (this.secondesAvantRenvoi() > 0) return;
    this.codeDemo.set(this.genererCodeDemo());
    this.codeEntre.set('');
    this.essaisCode.set(0);
    this.secondesCodeRestantes.set(300);
    this.secondesAvantRenvoi.set(30);
    this.lancerHorlogeCode();
    this.erreur.set('Un nouveau code de démonstration a été généré.');
  }

  private genererCodeDemo(): string {
    const lettres = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const chiffres = '23456789';
    const alphabet = lettres + chiffres;
    const octets = crypto.getRandomValues(new Uint8Array(6));
    const code = Array.from(octets, (valeur) => alphabet[valeur % alphabet.length]);
    if (!code.some((caractere) => lettres.includes(caractere))) code[0] = lettres[octets[0] % lettres.length];
    if (!code.some((caractere) => chiffres.includes(caractere))) code[5] = chiffres[octets[5] % chiffres.length];
    return code.join('');
  }

  arreterVerification() { this.arreterHorlogeCode(); }

  get tempsCodeRestant() { return this.formaterTemps(this.secondesCodeRestantes()); }
  get tempsAvantRenvoi() { return this.formaterTemps(this.secondesAvantRenvoi()); }

  private formaterTemps(secondes: number) {
    return `${String(Math.floor(secondes / 60)).padStart(2, '0')}:${String(secondes % 60).padStart(2, '0')}`;
  }

  private lancerHorlogeCode() {
    this.arreterHorlogeCode();
    this.intervalleCode = window.setInterval(() => {
      this.secondesCodeRestantes.update((valeur) => Math.max(0, valeur - 1));
      this.secondesAvantRenvoi.update((valeur) => Math.max(0, valeur - 1));
      if (this.secondesCodeRestantes() === 0) {
        this.arreterHorlogeCode();
        this.erreur.set('Le code a expiré. Demande un nouveau code.');
      }
    }, 1000);
  }

  private arreterHorlogeCode() {
    if (this.intervalleCode !== undefined) window.clearInterval(this.intervalleCode);
    this.intervalleCode = undefined;
  }

  private envoyerPaiement(forcerEchec = false) {
    const reservation = this.reservation();
    if (!reservation) return;
    this.envoi.set(true);
    this.erreur.set('');
    const numero = this.form.controls.numero.value.replace(/\D/g, '');
    const carte = this.mode() === 'CARTE_BANCAIRE'
      ? {
          numeroCarte: numero,
          titulaireCarte: this.form.controls.titulaire.value.trim().replace(/\s+/g, ' '),
          expirationCarte: this.form.controls.expiration.value,
          cryptogramme: this.form.controls.cryptogramme.value,
          codeSecure: this.codeEntre(),
          otpEssais: this.essaisCode(),
        }
      : undefined;
    const simulationEchec = forcerEchec || (this.mode() === 'CARTE_BANCAIRE' && this.form.controls.cryptogramme.value === '000');
    this.api.payer(reservation.idReservation, this.mode(), simulationEchec, carte).pipe(finalize(() => this.envoi.set(false))).subscribe({
      next: (paiement) => {
        this.paiement.set(paiement);
        if (paiement.statut === 'ECHOUE') {
          this.erreur.set('Paiement refusé. Ta réservation reste en attente. Tu peux réessayer avant la fin du compte à rebours.');
          this.ecran.set('resultat');
          return;
        }
        this.ecran.set('resultat');
        void this.creerQr(reservation.numeroReservation);
      },
      error: (e: { error?: { detail?: string; message?: string }; status?: number }) => {
        this.erreur.set(e.error?.detail || e.error?.message || 'Le paiement n’a pas abouti. Réessaie.');
        if (this.ecran() === 'securite' && this.secondesCodeRestantes() > 0) this.lancerHorlogeCode();
      },
    });
  }

  private async creerQr(reference: string) {
    try { this.qrImage.set(await QRCode.toDataURL(`GUIDINI:${reference}`, { width: 180, margin: 1, color: { dark: '#102957', light: '#ffffff' } })); }
    catch { this.qrImage.set(''); }
  }

  recommencer() {
    const id = this.reservation()?.idActivite;
    if (id) void this.router.navigate(['/touriste/reservation', id]);
    else void this.router.navigate(['/touriste/catalogue']);
  }

  telechargerRecu() {
    const reservation = this.reservation();
    if (!reservation) return;
    const paiement = this.paiement();
    const mode = this.mode() === 'CARTE_BANCAIRE' ? 'Carte bancaire' : this.mode() === 'PAYPAL' ? 'PayPal' : 'Espèces';
    const opened = ouvrirRecuImprimable({
      reference: reservation.numeroReservation,
      experience: this.titreExperience(),
      voyageur: this.nomClient(),
      dateExperience: reservation.dateExperience
        ? new Date(reservation.dateExperience).toLocaleDateString('fr-TN', { dateStyle: 'long' })
        : 'À confirmer avec le prestataire',
      nombreVoyageurs: reservation.nombrePlaces,
      montant: reservation.montantTotal,
      modePaiement: mode,
      statutPaiement: paiement?.statut || reservation.statutPaiement || 'EN_ATTENTE',
      carte: paiement?.quatreDerniersChiffres
        ? `${paiement.marqueCarte || 'Carte'} se terminant par ${paiement.quatreDerniersChiffres}`
        : undefined,
    });
    if (!opened) this.erreur.set('Autorise les fenêtres pop-up pour ouvrir le reçu.');
  }
  ngOnDestroy() {
    if (this.intervalle !== undefined) window.clearInterval(this.intervalle);
    if (this.delaiPaypal !== undefined) window.clearTimeout(this.delaiPaypal);
    this.arreterHorlogeCode();
  }
}
