import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import QRCode from 'qrcode';
import { Session } from '../ms1-users/session';
import { CatalogueStore } from '../ms2-produit-offreTouristique/admin/catalogue.store';
import { PaiementResponse, ReservationResponse, ReservationsApi, TypeReservation } from './reservations-api';
import { ouvrirRecuImprimable } from './recu-imprimable';
import { CalendrierReservations } from './calendrier-reservations';

interface DestinationModifiable {
  cle: string;
  libelle: string;
  typeReservation: TypeReservation;
  id: number;
}

@Component({
  selector: 'app-mes-reservations',
  imports: [RouterLink, DatePipe, DecimalPipe, FormsModule, CalendrierReservations],
  templateUrl: './mes-reservations.html',
  styleUrl: './mes-reservations.scss',
})
export class MesReservations implements OnDestroy {
  private readonly api = inject(ReservationsApi);
  private readonly session = inject(Session);
  private readonly catalogue = inject(CatalogueStore);
  private readonly router = inject(Router);
  readonly utilisateur = computed(() => this.session.connecte());
  readonly reservations = signal<ReservationResponse[]>([]);
  readonly paiementsReservation = signal<Record<number, PaiementResponse>>({});
  readonly montantsPayes = signal<Record<number, number>>({});
  readonly filtre = signal<'TOUTES' | 'AVENIR' | 'PAIEMENT' | 'VECUES' | 'ANNULEES'>('TOUTES');
  readonly recherche = signal('');
  readonly vue = signal<'LISTE' | 'CALENDRIER'>('LISTE');
  readonly titresReservations = computed(() => Object.fromEntries(this.reservations().map((r) => [r.idReservation, this.titreReservation(r)])));
  readonly chargement = signal(true);
  readonly erreur = signal('');
  readonly actionMessage = signal('');
  readonly actionEnCours = signal<number | null>(null);
  readonly detailsOuverts = signal<number | null>(null);
  readonly annulationDemandee = signal<ReservationResponse | null>(null);
  readonly modificationDemandee = signal<ReservationResponse | null>(null);
  readonly participantsModifies = signal<string[]>([]);
  readonly adultesModifies = signal(0);
  readonly enfantsModifies = signal(0);
  readonly destinationChoisie = signal('');
  readonly destinationsModifiables = computed<DestinationModifiable[]>(() => {
    const destinations: DestinationModifiable[] = [
      ...this.catalogue.produitsPublies().map((p) => ({
        cle: `ACTIVITE:${p.idProduit}`,
        libelle: `${p.categorie === 'CIRCUIT' ? 'Circuit' : 'Activité'} · ${p.titre}${p.destination ? ` — ${p.destination}` : ''}`,
        typeReservation: 'ACTIVITE' as const,
        id: p.idProduit,
      })),
      ...this.catalogue.offres().filter((o) => o.statut === 'PUBLIEE').map((o) => ({
        cle: `OFFRE:${o.idOffre}`,
        libelle: `Offre · ${o.titre}`,
        typeReservation: 'OFFRE' as const,
        id: o.idOffre,
      })),
    ];
    const reservation = this.modificationDemandee();
    if (reservation) {
      const cle = `${reservation.typeReservation}:${reservation.typeReservation === 'OFFRE' ? reservation.idOffre : reservation.idActivite}`;
      if (!destinations.some((d) => d.cle === cle)) {
        destinations.unshift({ cle, libelle: this.titreReservation(reservation), typeReservation: reservation.typeReservation, id: reservation.typeReservation === 'OFFRE' ? reservation.idOffre! : reservation.idActivite! });
      }
    }
    return destinations;
  });
  readonly erreurModification = signal('');
  readonly messageModification = signal('');
  readonly motifAnnulation = signal('');
  readonly qrCodes = signal<Record<number, string>>({});
  readonly resultatAnnulation = signal<{ titre: string; message: string; remboursement: boolean } | null>(null);
  readonly totalDonsAnime = signal(0);
  readonly voyageursSolidairesAnimes = signal(0);
  readonly dons = signal<Record<number, number>>({});
  readonly reservationsVisibles = computed(() => {
    const terme = this.recherche().trim().toLocaleLowerCase('fr');
    return this.reservations().filter((r) => {
      const filtre = this.filtre();
      if (filtre === 'AVENIR' && !(r.statut === 'CONFIRMEE' && !this.estTerminee(r) && !this.estAPayer(r))) return false;
      if (filtre === 'PAIEMENT' && !this.estAPayer(r)) return false;
      if (filtre === 'VECUES' && !this.estTerminee(r)) return false;
      if (filtre === 'ANNULEES' && r.statut !== 'ANNULEE') return false;
      if (!terme) return true;
      return [r.numeroReservation, this.titreReservation(r), ...r.participants].join(' ').toLocaleLowerCase('fr').includes(terme);
    });
  });
  readonly nombreAVenir = computed(() => this.reservations().filter((r) => r.statut === 'CONFIRMEE' && !this.estTerminee(r) && !this.estAPayer(r)).length);
  readonly nombreAPayer = computed(() => this.reservations().filter((r) => this.estAPayer(r)).length);
  readonly nombreVecues = computed(() => this.reservations().filter((r) => this.estTerminee(r)).length);
  readonly nombreAnnulees = computed(() => this.reservations().filter((r) => r.statut === 'ANNULEE').length);
  readonly donPersonnel = computed(() => this.reservations().reduce((total, r) => total + (this.dons()[r.idReservation] ?? (this.estSolidaire(r) ? r.montantDon : 0)), 0));
  private minuterieResultat?: number;
  private animationImpactFrame?: number;

  constructor() {
    this.charger();
    if (!this.catalogue.produits().length && !this.catalogue.offres().length) void this.catalogue.charger();
  }

  produitReservation(r: ReservationResponse) {
    return r.idActivite ? this.catalogue.produit(r.idActivite) : undefined;
  }

  titreReservation(r: ReservationResponse) {
    if (r.typeReservation === 'OFFRE') return this.catalogue.offre(r.idOffre || 0)?.titre || 'Votre escapade en offre';
    return this.produitReservation(r)?.titre || 'Votre activité en Tunisie';
  }

  categorie(r: ReservationResponse) {
    if (r.typeReservation === 'OFFRE') return 'Offre';
    const produit = this.produitReservation(r);
    if (produit?.categorie === 'CIRCUIT') return 'Circuit';
    const categorie = (produit?.sousCategorie || '').toLocaleLowerCase('fr');
    if (categorie.includes('culture') || categorie.includes('histor')) return 'Culture';
    if (categorie.includes('aventure') || categorie.includes('sport')) return 'Aventure';
    return 'Activité';
  }

  imageReservation(r: ReservationResponse) {
    const image = r.typeReservation === 'OFFRE'
      ? this.catalogue.offre(r.idOffre || 0)?.produitIds.map((id) => this.catalogue.produit(id)?.imagePrincipale).find(Boolean)
      : this.produitReservation(r)?.imagePrincipale;
    return image ? `url("${image.replaceAll('"', '%22')}")` : '';
  }

  libelleStatutCourt(r: ReservationResponse) {
    if (r.modePaiement === 'ESPECES' && this.estAPayer(r)) return 'À régler sur place';
    if (r.statut === 'CONFIRMEE') return this.estTerminee(r) ? 'Vécue' : 'Confirmée';
    if (r.statut === 'EN_ATTENTE_PAIEMENT') return 'Paiement en attente';
    if (r.statut === 'ANNULEE') return 'Annulée';
    return 'Expirée';
  }

  nombreVoyageursLabel(r: ReservationResponse) {
    const adultes = r.nombreAdultes || r.nombrePlaces;
    const enfants = r.nombreEnfants || 0;
    if (enfants) return `${adultes} adulte${adultes > 1 ? 's' : ''} · ${enfants} enfant${enfants > 1 ? 's' : ''}`;
    return `${r.nombrePlaces} adulte${r.nombrePlaces > 1 ? 's' : ''}`;
  }

  resumePaiement(r: ReservationResponse) {
    const paiement = this.paiementsReservation()[r.idReservation];
    if (paiement?.acompte20) {
      const reste = this.resteAPayer(r).toLocaleString('fr-TN');
      if (!r.datePrelevement) return `Acompte 20 % payé · reste ${reste} DT, échéance non définie`;
      return `Acompte 20 % payé · reste ${reste} DT prélevé automatiquement le ${new Date(r.datePrelevement).toLocaleString('fr-TN')}`;
    }
    if (r.modePaiement === 'ESPECES' && r.statutPaiement === 'EN_ATTENTE' && r.dateLimitePaiement) {
      return `À payer à l’agence avant le ${new Date(r.dateLimitePaiement).toLocaleString('fr-TN')}`;
    }
    if ((this.montantsPayes()[r.idReservation] || 0) > 0 && this.resteAPayer(r) > 0) {
      return `Paiement partiel · reste ${this.resteAPayer(r).toLocaleString('fr-TN')} DT à régler`;
    }
    if ((r.montantRemboursementEnAttente || 0) > 0) return `Remboursement simulé · ${r.montantRemboursementEnAttente?.toLocaleString('fr-TN')} DT sous 24 h`;
    if (r.statutPaiement === 'REMBOURSE') return `Remboursé le ${r.dateAnnulation ? new Date(r.dateAnnulation).toLocaleDateString('fr-TN') : ''}`.trim();
    if (this.estAPayer(r)) return r.modePaiement === 'ESPECES' ? 'À régler sur place' : 'Non payé';
    return `Payé par ${this.libelleMode(r.modePaiement)}`;
  }

  estAPayer(r: ReservationResponse) {
    return r.statut === 'EN_ATTENTE_PAIEMENT'
      || (r.modePaiement === 'ESPECES' && r.statutPaiement === 'EN_ATTENTE' && r.statut === 'CONFIRMEE');
  }

  resteAPayer(r: ReservationResponse) {
    return Math.max(0, r.montantTotal - (this.montantsPayes()[r.idReservation] || 0));
  }

  montantPaye(r: ReservationResponse) {
    return Math.min(r.montantTotal, Math.max(0, this.montantsPayes()[r.idReservation] || 0));
  }

  aUnReste(r: ReservationResponse) {
    return r.statut !== 'ANNULEE' && this.montantPaye(r) > 0 && this.resteAPayer(r) > 0;
  }

  progressionPaiement(r: ReservationResponse) {
    return r.montantTotal > 0 ? Math.min(100, (this.montantPaye(r) / r.montantTotal) * 100) : 0;
  }

  montantAffiche(r: ReservationResponse) {
    const paiement = this.paiementsReservation()[r.idReservation];
    const paye = this.montantsPayes()[r.idReservation] || 0;
    if ((r.montantRemboursementEnAttente || 0) > 0) return r.montantRemboursementEnAttente || 0;
    if (paiement?.acompte20 || (paye > 0 && this.resteAPayer(r) > 0)) return paye || paiement?.montant || 0;
    return r.montantTotal + (r.statutPaiement === 'REMBOURSE' ? 0 : (r.montantDon || 0));
  }

  libelleMontant(r: ReservationResponse) {
    if (this.paiementsReservation()[r.idReservation]?.acompte20
        || ((this.montantsPayes()[r.idReservation] || 0) > 0 && this.resteAPayer(r) > 0)) return 'Acompte versé';
    if ((r.montantRemboursementEnAttente || 0) > 0) return 'Remboursement';
    return this.estAPayer(r) ? 'À payer' : r.statutPaiement === 'REMBOURSE' ? 'Remboursé' : 'Payé';
  }

  charger() {
    const compte = this.utilisateur();
    if (!compte || compte.role !== 'TOURISTE') {
      this.chargement.set(false);
      this.erreur.set('Connecte-toi avec ton compte touriste pour consulter tes réservations.');
      return;
    }
    this.chargerImpact();
    this.chargement.set(true);
    this.erreur.set('');
    this.api.listerPourClient(compte.id).pipe(finalize(() => this.chargement.set(false))).subscribe({
      next: (liste) => {
        const triees = [...liste].sort((a, b) => b.dateReservation.localeCompare(a.dateReservation));
        this.reservations.set(triees);
        this.chargerPaiements(triees);
        void this.genererBillets(triees);
      },
      error: (e) => this.erreur.set(e.status === 0 || e.status === 502 || e.status === 503
        ? 'Le service des réservations est indisponible. Vérifie que la Gateway et MS3 sont démarrés.'
        : 'Impossible de charger tes réservations pour le moment.'),
    });
  }

  private chargerPaiements(reservations: ReservationResponse[]) {
    for (const reservation of reservations) {
      if (reservation.statut === 'ANNULEE' || reservation.statut === 'EXPIREE') continue;
      this.api.paiementsReservation(reservation.idReservation).subscribe({
        next: (paiements) => {
          const dernier = [...paiements].sort((a, b) => b.datePaiement.localeCompare(a.datePaiement))[0];
          if (dernier) this.paiementsReservation.update((actuels) => ({ ...actuels, [reservation.idReservation]: dernier }));
          const paye = paiements.filter((p) => p.statut === 'VALIDE')
            .reduce((total, p) => total + Math.max(0, p.montant - (p.montantDon || 0)), 0);
          const dons = paiements.filter((p) => p.statut === 'VALIDE' || (p.mode === 'ESPECES' && p.statut === 'EN_ATTENTE'))
            .reduce((total, p) => total + (p.montantDon || 0), 0);
          this.dons.update((actuels) => ({ ...actuels, [reservation.idReservation]: dons }));
          this.montantsPayes.update((actuels) => ({ ...actuels, [reservation.idReservation]: paye }));
        },
        error: () => undefined,
      });
    }
  }

  remplacerReservation(maj: ReservationResponse) {
    this.reservations.update((liste) => liste.map((r) => r.idReservation === maj.idReservation ? maj : r));
  }

  ouvrirFiltre(filtre: 'AVENIR' | 'PAIEMENT' | 'VECUES') { this.vue.set('LISTE'); this.filtre.set(filtre); }

  libelleType(r: ReservationResponse) { return r.typeReservation === 'OFFRE' ? 'Offre touristique' : 'Activité ou circuit'; }

  libelleMode(mode: ReservationResponse['modePaiement']) {
    return mode === 'CARTE_BANCAIRE' ? 'Carte bancaire' : mode === 'PAYPAL' ? 'PayPal' : mode === 'ESPECES' ? 'Espèces' : 'Non réglé';
  }

  timeline(r: ReservationResponse) {
    if (r.statut === 'ANNULEE') return ['Créée', 'Annulée'];
    if (r.statut === 'EXPIREE') return ['Créée', 'Expirée'];
    if (r.statut === 'CONFIRMEE') return ['Créée', 'Confirmée'];
    return ['Créée', 'En attente de paiement'];
  }

  estTerminee(r: ReservationResponse) {
    return r.statut === 'CONFIRMEE' && !!r.dateExperience && new Date(r.dateExperience).getTime() < Date.now();
  }

  peutAnnuler(r: ReservationResponse) {
    if (r.statut !== 'CONFIRMEE' && r.statut !== 'EN_ATTENTE_PAIEMENT') return false;
    return !r.dateExperience || Date.now() < Date.parse(r.dateExperience);
  }

  peutModifierParticipants(r: ReservationResponse) {
    return (r.statut === 'CONFIRMEE' && !this.estTerminee(r))
      || (r.statut === 'EN_ATTENTE_PAIEMENT' && this.peutPayer(r));
  }

  ouvrirModificationParticipants(r: ReservationResponse) {
    this.modificationDemandee.set(r);
    this.participantsModifies.set([...r.participants]);
    this.adultesModifies.set(r.nombreAdultes ?? r.nombrePlaces);
    this.enfantsModifies.set(r.nombreEnfants ?? 0);
    this.destinationChoisie.set(`${r.typeReservation}:${r.typeReservation === 'OFFRE' ? r.idOffre : r.idActivite}`);
    this.erreurModification.set('');
    this.messageModification.set('');
  }

  fermerModificationParticipants() {
    if (this.actionEnCours() === this.modificationDemandee()?.idReservation) return;
    this.modificationDemandee.set(null);
    this.erreurModification.set('');
  }

  modifierNomParticipant(index: number, nom: string) {
    this.participantsModifies.update((noms) => noms.map((actuel, i) => i === index ? nom : actuel));
  }

  ajouterVoyageurAdulte() {
    const reservation = this.modificationDemandee();
    if (!reservation || !this.peutModifierParticipants(reservation)) return;
    this.participantsModifies.update((noms) => [...noms, '']);
    this.adultesModifies.update((nombre) => nombre + 1);
  }

  ajouterVoyageurEnfant() {
    const reservation = this.modificationDemandee();
    if (!reservation || !this.peutModifierParticipants(reservation)) return;
    this.participantsModifies.update((noms) => [...noms, '']);
    this.enfantsModifies.update((nombre) => nombre + 1);
  }

  peutAjouterVoyageur() {
    const reservation = this.modificationDemandee();
    return !!reservation && this.peutModifierParticipants(reservation);
  }

  nomsParticipantsValides() {
    const noms = this.participantsModifies().map((nom) => nom.trim().replace(/\s+/g, ' '));
    const nomComplet = /^\p{L}+(?:[ '\u2019-]\p{L}+)+$/u;
    return noms.length > 0
      && noms.every((nom) => nom.length >= 2 && nom.length <= 50 && nomComplet.test(nom))
      && new Set(noms.map((nom) => nom.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('fr'))).size === noms.length;
  }

  enregistrerParticipants() {
    const reservation = this.modificationDemandee();
    if (!reservation || !this.nomsParticipantsValides()) return;
    const participants = this.participantsModifies().map((nom) => nom.trim().replace(/\s+/g, ' '));
    const destination = this.destinationsModifiables().find((item) => item.cle === this.destinationChoisie());
    if (!destination) {
      this.erreurModification.set('Choisis une activité, un circuit ou une offre du catalogue.');
      return;
    }
    this.actionEnCours.set(reservation.idReservation);
    this.erreurModification.set('');
    this.api.modifierReservation(reservation.idReservation, {
      participants,
      nombreAdultes: this.adultesModifies(),
      nombreEnfants: this.enfantsModifies(),
      typeReservation: destination.typeReservation,
      idActivite: destination.typeReservation === 'ACTIVITE' ? destination.id : null,
      idOffre: destination.typeReservation === 'OFFRE' ? destination.id : null,
    })
      .pipe(finalize(() => this.actionEnCours.set(null)))
      .subscribe({
        next: (resultat) => {
          const maj = resultat.reservation;
          this.reservations.update((liste) => liste.map((item) => item.idReservation === maj.idReservation ? maj : item));
          this.modificationDemandee.set(null);
          if (resultat.montantSupplementaire > 0) {
            void this.router.navigate(['/touriste/paiement', maj.idReservation], {
              queryParams: maj.statut === 'CONFIRMEE' ? { modification: 'true' } : {},
            });
          } else if (resultat.montantRemboursement > 0) {
            this.messageModification.set(`Modification enregistrée. Le remboursement simulé de ${resultat.montantRemboursement.toLocaleString('fr-TN', { minimumFractionDigits: 3 })} DT sera traité sous 24 h.`);
          } else {
            this.messageModification.set('La destination et les voyageurs de ta réservation ont été mis à jour.');
          }
        },
        error: (e: { error?: { message?: string; detail?: string }; status?: number }) => {
          this.erreurModification.set(e.error?.message || e.error?.detail || (e.status === 403
            ? 'Seul le propriétaire de cette réservation peut modifier les voyageurs.'
            : e.status === 409
              ? 'Cette réservation n’est plus modifiable.'
              : 'La modification n’a pas abouti. Vérifie les noms et réessaie.'));
        },
      });
  }

  peutRembourser(r: ReservationResponse) {
    return r.statutPaiement === 'VALIDE' && !!r.dateExperience
      && Date.now() < Date.parse(r.dateExperience) - 48 * 60 * 60 * 1000;
  }

  estSolidaire(r: ReservationResponse) {
    return r.arrondiAccepte && (r.montantDon || 0) > 0 && r.statutPaiement !== 'REMBOURSE';
  }

  peutPayer(r: ReservationResponse) {
    return r.statut === 'EN_ATTENTE_PAIEMENT' && (!r.dateExpiration || Date.now() < Date.parse(r.dateExpiration));
  }

  tempsRestant(r: ReservationResponse) {
    if (!r.dateExpiration) return '';
    const secondes = Math.max(0, Math.floor((Date.parse(r.dateExpiration) - Date.now()) / 1000));
    return `${String(Math.floor(secondes / 60)).padStart(2, '0')}:${String(secondes % 60).padStart(2, '0')}`;
  }

  libelleStatut(r: ReservationResponse) {
    if (this.estTerminee(r)) return 'Terminée';
    return ({ CONFIRMEE: 'Confirmée', EN_ATTENTE_PAIEMENT: 'En attente de paiement', ANNULEE: 'Annulée', EXPIREE: 'Expirée' })[r.statut];
  }

  basculerDetails(id: number) { this.detailsOuverts.update((actuel) => actuel === id ? null : id); }

  annuler(r: ReservationResponse) {
    this.annulationDemandee.set(r);
    this.motifAnnulation.set('');
    this.actionMessage.set('');
  }

  fermerConfirmationAnnulation() {
    if (this.actionEnCours() === this.annulationDemandee()?.idReservation) return;
    this.annulationDemandee.set(null);
  }

  confirmerAnnulation() {
    const reservation = this.annulationDemandee();
    if (!reservation) return;
    this.actionEnCours.set(reservation.idReservation);
    this.actionMessage.set('');
    this.api.annuler(reservation.idReservation, this.motifAnnulation().trim() || undefined)
      .pipe(finalize(() => this.actionEnCours.set(null)))
      .subscribe({
        next: (maj) => {
          this.reservations.update((liste) => liste.map((item) => item.idReservation === maj.idReservation ? maj : item));
          this.annulationDemandee.set(null);
          const remboursement = maj.statutPaiement === 'REMBOURSE';
          this.afficherResultatAnnulation(remboursement, reservation.montantTotal + (reservation.montantDon || 0));
        },
        error: (e: { error?: { message?: string; detail?: string }; status?: number }) => {
          this.annulationDemandee.set(null);
          this.actionMessage.set(e.error?.message || e.error?.detail || (e.status === 400
          ? 'Cette expérience est déjà passée et ne peut plus être annulée.'
            : e.status === 404
              ? 'MS3 semble encore lancé avec une ancienne version. Redémarre MS3 pour activer cette route d’annulation.'
            : e.status === 403
              ? 'Seul le compte associé à cette réservation peut l’annuler.'
              : e.status === 409
                ? 'Cette réservation est déjà annulée ou expirée.'
                : 'Le service n’a pas pu annuler cette réservation. Réessaie dans quelques instants.'));
        },
      });
  }

  private afficherResultatAnnulation(remboursement: boolean, montant: number) {
    if (this.minuterieResultat !== undefined) window.clearTimeout(this.minuterieResultat);
    this.resultatAnnulation.set(remboursement
      ? {
          titre: 'Réservation annulée',
          message: `Le remboursement de ${montant.toLocaleString('fr-TN')} TND est enregistré en mode démonstration. Aucun transfert bancaire réel n’est déclenché ; en production, l’affichage peut prendre jusqu’à 24 h selon la banque.`,
          remboursement: true,
        }
      : {
          titre: 'Réservation annulée',
          message: 'Votre réservation est annulée. Aucun remboursement n’est à effectuer, car aucun paiement validé n’est associé.',
          remboursement: false,
        });
    this.minuterieResultat = window.setTimeout(() => this.resultatAnnulation.set(null), 9000);
  }

  fermerResultatAnnulation() {
    if (this.minuterieResultat !== undefined) window.clearTimeout(this.minuterieResultat);
    this.resultatAnnulation.set(null);
  }

  finaliserPaiement(r: ReservationResponse) {
    void this.router.navigate(['/touriste/paiement', r.idReservation]);
  }

  private async genererBillets(reservations: ReservationResponse[]) {
    const qrs = { ...this.qrCodes() };
    for (const reservation of reservations) {
      if (reservation.statut === 'CONFIRMEE' && !qrs[reservation.idReservation]) {
        try { qrs[reservation.idReservation] = await QRCode.toDataURL(this.urlBillet(reservation.jetonBillet), { width: 144, margin: 1 }); }
        catch { /* Le reçu reste consultable même si la génération locale du QR échoue. */ }
      }
    }
    this.qrCodes.set(qrs);
  }

  urlBillet(jeton: string) {
    return `${window.location.origin.replace('localhost', '192.168.2.134')}/billet/${encodeURIComponent(jeton)}`;
  }

  private chargerImpact() {
    this.api.impact().subscribe({
      next: (impact) => this.animerImpact(impact.totalDons, impact.nombreVoyageursSolidaires),
    });
  }

  private animerImpact(totalDons: number, voyageurs: number) {
    if (this.animationImpactFrame !== undefined) cancelAnimationFrame(this.animationImpactFrame);
    const departDons = this.totalDonsAnime();
    const departVoyageurs = this.voyageursSolidairesAnimes();
    const debut = performance.now();
    const duree = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 850;
    const avancer = (maintenant: number) => {
      const progression = duree === 0 ? 1 : Math.min(1, (maintenant - debut) / duree);
      const adoucie = 1 - Math.pow(1 - progression, 3);
      this.totalDonsAnime.set(departDons + (totalDons - departDons) * adoucie);
      this.voyageursSolidairesAnimes.set(Math.round(departVoyageurs + (voyageurs - departVoyageurs) * adoucie));
      if (progression < 1) this.animationImpactFrame = requestAnimationFrame(avancer);
      else this.animationImpactFrame = undefined;
    };
    this.animationImpactFrame = requestAnimationFrame(avancer);
  }

  ngOnDestroy() {
    if (this.minuterieResultat !== undefined) window.clearTimeout(this.minuterieResultat);
    if (this.animationImpactFrame !== undefined) cancelAnimationFrame(this.animationImpactFrame);
  }

  imprimerRecu(r: ReservationResponse) {
    const statut = r.statutPaiement || 'EN_ATTENTE';
    const ouvert = ouvrirRecuImprimable({
      reference: r.numeroReservation,
      experience: this.libelleType(r),
      voyageur: r.participants[0] || 'Voyageur Guidini',
      dateExperience: r.dateExperience
        ? new Date(r.dateExperience).toLocaleDateString('fr-TN', { dateStyle: 'long' })
        : 'À confirmer avec le prestataire',
      nombreVoyageurs: r.nombrePlaces,
      montant: r.montantTotal + (r.montantDon || 0),
      montantDon: r.montantDon || 0,
      voyageurSolidaire: this.estSolidaire(r),
      modePaiement: this.libelleMode(r.modePaiement),
      statutPaiement: statut,
    });
    if (!ouvert) this.actionMessage.set('Autorise les fenêtres pop-up pour ouvrir le reçu.');
  }
}
