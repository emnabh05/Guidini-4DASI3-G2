import { aujourdHui } from '../../dates-ms4';
import { NgTemplateOutlet } from '@angular/common';
import { Session } from '../../../ms1-users/session';
import { MonVehicule } from './mon-vehicule';
import { FicheVehicule } from '../../fiche-vehicule';
import { ApiMs4 } from '../../api-ms4';
import { MissionsEtat } from '../partage/missions-etat';
import { resource, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { OffreProfessionnelle, OffresEtat, TypeOffre } from './offres-etat';

const nomsJours = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const dateCourte = new Intl.DateTimeFormat('fr-TN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const nomMois = new Intl.DateTimeFormat('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const nombre = new Intl.NumberFormat('fr-TN');

function dateIso(annee: number, mois: number, jour: number): string {
  return new Date(Date.UTC(annee, mois, jour)).toISOString().slice(0, 10);
}

function normaliser(texte: string): string {
  return texte.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

@Component({
  selector: 'app-offres-professionnelles',
  imports: [FormsModule, NgTemplateOutlet, MonVehicule, FicheVehicule],
  templateUrl: './offres-professionnelles.html',
  styleUrl: './offres-professionnelles.scss',
})
export class OffresProfessionnelles {
  readonly aujourdHui = aujourdHui;
  private readonly session = inject(Session);
  readonly chauffeur = computed(() => this.session.utilisateur()?.role === 'CHAUFFEUR');
  readonly etat = inject(OffresEtat);
  readonly joursSemaine = nomsJours;
  readonly recherche = signal('');
  readonly type = signal<TypeOffre | ''>('');
  readonly zone = signal('');
  readonly disponibilite = signal('');
  readonly mois = signal({ annee: new Date().getFullYear(), numero: new Date().getMonth() });
  readonly transactionEnCours = signal(false);
  readonly message = signal('');
  readonly selection = signal<OffreProfessionnelle | null>(null);
  mode: 'voir' | 'modifier' | 'publier' | 'supprimer' = 'voir';
  formulaire = this.nouvelleOffre();
  erreur = '';

  readonly types: { label: string; valeur: TypeOffre | ''; icone: string }[] = [
    { label: 'Toutes', valeur: '', icone: 'person' },
    { label: 'Guides', valeur: 'Guide touristique', icone: 'person' },
    { label: 'Chauffeurs', valeur: 'Chauffeur', icone: 'car' },
  ];
  readonly zones = computed(() => [...new Set(this.etat.offres().map(({ zone }) => zone))].sort());
  readonly moisLibelle = computed(() => {
    const { annee, numero } = this.mois();
    return nomMois.format(new Date(Date.UTC(annee, numero, 1)));
  });
  readonly cases = computed(() => {
    const { annee, numero } = this.mois();
    const depart = (new Date(Date.UTC(annee, numero, 1)).getUTCDay() + 6) % 7;
    const total = new Date(Date.UTC(annee, numero + 1, 0)).getUTCDate();
    return Array.from({ length: depart + total }, (_, index) => {
      const jour = index - depart + 1;
      return jour < 1 ? null : { jour, date: dateIso(annee, numero, jour) };
    });
  });
  private readonly api = inject(ApiMs4);
  private readonly missions = inject(MissionsEtat);
  readonly vehicules = resource({
    params: () => this.chauffeur() ? this.session.utilisateur()?.id : undefined,
    loader: () => this.api.mesVehicules()
  });
  readonly absences = resource({loader: () => this.api.absences()});
  private libre(date:string) {
    return (!this.chauffeur() || (this.vehicules.hasValue() && (!this.vehicules.value().length || this.vehicules.value().some(v => v.disponible))))
      && this.absences.hasValue() && !this.absences.value().some(a => a.debut <= date && date <= a.fin)
      && !this.missions.invitations().some(({invitation:i}) => i?.statut === 'RETENUE'
        && i.mission.statut !== 'TERMINEE' && i.mission.statut !== 'ANNULEE'
        && i.mission.dateDebut <= date && date <= i.mission.dateFin);
  }
  readonly joursDisponibles = computed(() => new Set(this.cases().flatMap(jour =>
    jour && this.libre(jour.date) && this.etat.publiees().some(o => o.debut <= jour.date && o.fin >= jour.date) ? [jour.date] : [],
  )));
  readonly resultats = computed(() => {
    const recherche = normaliser(this.recherche());
    return this.etat.offres().filter((offre) => {
      if (this.type() && offre.type !== this.type()) return false;
      if (this.zone() && offre.zone !== this.zone()) return false;
      if (!normaliser([offre.titre, offre.type, offre.zone, offre.description].join(' ')).includes(recherche)) return false;
      return this.disponibilite() !== 'mois' || !offre.debut || (offre.statut === 'Publiée' && [...this.joursDisponibles()].some(d => offre.debut <= d && d <= offre.fin));
    });
  });

  readonly icones: Record<string, string> = {
    search: 'm15 15 5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
    brief: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18M11 13v2h2v-2',
    pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 14h2m4 0h2m-8 3h2',
    plus: 'M12 7v10m-5-5h10M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0z',
    person: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 22v-2a8 8 0 0 1 16 0v2',
    car: 'M4 11l2-5h12l2 5v7H4zM4 14h16M5 18v2m14-2v2',
    check: 'm5 12 4 4L19 6',
    wait: 'M6 3h12M6 21h12M7 3v4c0 3 3 4 5 5-2 1-5 2-5 5v4m10-18v4c0 3-3 4-5 5 2 1 5 2 5 5v4',
    eye: 'M2 12c2-4 6-7 10-7s8 3 10 7c-2 4-6 7-10 7s-8-3-10-7zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    edit: 'm4 20 4-.8L20 7l-3-3L5 16zM14 7l3 3',
    trash: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    left: 'm15 5-7 7 7 7',
    right: 'm9 5 7 7-7 7',
    down: 'm5 9 7 7 7-7',
  };

  compter(type: TypeOffre | ''): number {
    return this.etat.offres().filter((offre) => !type || offre.type === type).length;
  }

  prix(tarif: number): string {
    return nombre.format(tarif) + ' DT / jour';
  }

  dates(offre: OffreProfessionnelle): string {
    if (!offre.debut) return 'Toute l’année';
    return dateCourte.formatRange(new Date(offre.debut), new Date(offre.fin));
  }

  changerMois(delta: number): void {
    const { annee, numero } = this.mois();
    const date = new Date(Date.UTC(annee, numero + delta, 1));
    this.mois.set({ annee: date.getUTCFullYear(), numero: date.getUTCMonth() });
  }

  ouvrir(dialogue: HTMLDialogElement, mode: typeof this.mode, offre?: OffreProfessionnelle): void {
    this.message.set('');
    this.erreur = '';
    this.mode = mode;
    this.selection.set(offre ?? null);
    if (mode === 'publier' || mode === 'modifier') {
      this.formulaire = offre ? { ...offre } : this.nouvelleOffre();
    }
    dialogue.showModal();
  }

  async enregistrer(dialogue: HTMLDialogElement) {
    if (this.transactionEnCours()) return;
    const { titre, zone, tarif, debut, fin } = this.formulaire;
    if ((debut && debut < aujourdHui()) || (fin && fin < aujourdHui())) {
      this.erreur = 'Choisissez des dates à partir d’aujourd’hui.';
      return;
    }
    if (!titre.trim() || !zone.trim() || tarif === null || !Number.isFinite(tarif) || tarif < 0) {
      this.erreur = 'Renseignez le titre, la zone et un tarif valide.';
      return;
    }
    if (!debut || !fin || fin < debut || !this.formulaire.description.trim() || !this.formulaire.langue.trim()) {
      this.erreur = 'Indiquez une période complète et une fin postérieure ou égale au début.';
      return;
    }
    const image = this.formulaire.type === 'Chauffeur' ? '/images/sahara.jpg' : '/images/carthage.jpg';
    this.transactionEnCours.set(true);
    try {
      await this.etat.sauvegarder({ ...this.formulaire, titre: titre.trim(), zone: zone.trim(),
        description: this.formulaire.description.trim(), tarif, image });
      this.message.set(this.mode === 'publier' ? 'Offre publiée.' : 'Offre modifiée.');
      dialogue.close();
    } catch {
      this.erreur = 'Impossible d’enregistrer cette offre. Vérifiez votre rôle et les champs saisis.';
    } finally {
      this.transactionEnCours.set(false);
    }
  }

  async supprimer(dialogue: HTMLDialogElement) {
    const offre = this.selection();
    if (!offre || this.transactionEnCours()) return;
    this.transactionEnCours.set(true);
    try {
      await this.etat.supprimer(offre.id);
      if (this.zone() && !this.zones().includes(this.zone())) this.zone.set('');
      this.message.set('Offre supprimée.');
      dialogue.close();
    } catch {
      this.erreur = 'Impossible de supprimer cette offre.';
    } finally {
      this.transactionEnCours.set(false);
    }
  }

  reinitialiser(): void {
    this.recherche.set('');
    this.type.set('');
    this.zone.set('');
    this.disponibilite.set('');
  }

  private nouvelleOffre(): Omit<OffreProfessionnelle, 'tarif'> & { tarif: number | null } {
    return { id: '', titre: '', type: this.chauffeur() ? 'Chauffeur' : 'Guide touristique', zone: '', description: '', langue: 'Français', tarif: null,
      debut: '', fin: '', statut: 'Publiée', image: '' };
  }
}
