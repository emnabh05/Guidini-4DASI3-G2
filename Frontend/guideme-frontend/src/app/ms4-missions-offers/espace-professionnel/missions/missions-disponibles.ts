import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Session } from '../../../ms1-users/session';
import { Negociation } from '../../negociation';
import type { Mission } from '../partage/missions-etat';
import { ApiMs4 } from '../../api-ms4';
import { Component, computed, inject, signal, effect } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconesProfessionnelles, MissionsEtat } from '../partage/missions-etat';
import { PanneauProfessionnel } from '../partage/panneau-professionnel';

@Component({
  selector: 'app-missions-disponibles',
  imports: [Negociation, RouterLink, NgTemplateOutlet, FormsModule, PanneauProfessionnel],
  styleUrl: './mes-missions.scss',
  templateUrl: './missions-disponibles.html',
})
export class MissionsDisponibles {
  readonly etat = inject(MissionsEtat);
  private readonly api = inject(ApiMs4);
  readonly onglet = signal<'missions'|'disponibles'|'candidatures'>('missions');
  readonly personnelles = computed(() => this.onglet() === 'missions');
  private readonly session = inject(Session);
  readonly chauffeur = computed(() => this.session.utilisateur()?.role === 'CHAUFFEUR');
  readonly dossiers = computed(() => new Map(this.etat.invitations().map(m => [m.id,m.invitation])));
  readonly cible = signal<Mission|null>(null);
  readonly envoi = signal(false);
  readonly erreur = signal('');
  prix:number|null = null;
  motivation = '';

  ouvrirFormulaire(m:Mission, dialogue:HTMLDialogElement) {
    this.cible.set(m);
    this.prix = this.chauffeur() ? m.source.tarifChauffeur : m.source.tarifGuide;
    this.motivation = '';
    this.erreur.set('');
    dialogue.showModal();
  }

  async postuler(dialogue:HTMLDialogElement) {
    const m = this.cible();
    if (!m || this.envoi()) return;
    const texte = this.motivation.trim();
    const prix = this.prix;
    if (!texte || prix == null || prix <= 0 || prix >= 1e9 || Number(prix.toFixed(3)) !== prix) {
      this.erreur.set('Indiquez votre motivation et un prix positif avec trois décimales maximum.');
      return;
    }
    this.envoi.set(true);
    this.erreur.set('');
    try {
      await this.api.postuler(m.id, prix, texte);
      dialogue.close();
      this.onglet.set('candidatures');
      this.etat.message.set('Candidature envoyée au prestataire.');
      await this.etat.charger();
    } catch (e) {
      const erreur = e as {status:number; error?:{detail?:string}};
      this.erreur.set(erreur.error?.detail || 'Impossible de transmettre la candidature.');
      if (erreur.status === 409) await this.etat.charger();
    } finally { this.envoi.set(false); }
  }
  readonly filtre = signal('Toutes');
  readonly categories = [
    {statut:'À venir',titre:'À venir'}, {statut:'En cours',titre:'En cours'},
    {statut:'Terminée',titre:'Terminées'}, {statut:'Annulée',titre:'Annulées'}
  ];
  readonly liste = computed(() => this.etat.engagements().filter(x =>
    this.filtre() === 'Toutes' || x.statut === this.filtre()));
  readonly agences = signal(new Map<number,string>());
  private readonly demandees = new Set<number>();

  constructor() {
    effect(() => {
      for (const {invitation} of this.etat.engagements()) {
        const id = invitation.mission.createurId;
        if (this.demandees.has(id)) continue;
        this.demandees.add(id);
        this.api.agence(id).then(a => {
          if (a?.raisonSociale) this.agences.update(noms => new Map(noms).set(id,a.raisonSociale));
        }).catch(() => { /* L’identifiant reste visible si le profil MS1 est absent. */ });
      }
    });
  }

  compter(statut:string) { return this.etat.engagements().filter(x => x.statut === statut).length; }
  readonly icones = IconesProfessionnelles;
  readonly lieux = computed(() => [...new Set(this.etat.missions().map(({ lieu }) => lieu))]);
  readonly resultats = computed(() => this.etat.resultats().filter(m =>
    (this.chauffeur() ? m.source.nombreChauffeurs : m.source.nombreGuides) > 0));
  readonly periodes = computed(() => [...new Set(this.etat.missions().map(m => m.mois))].sort());
  readonly mois = new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'});
  libelleMois(date:string) { return this.mois.format(new Date(date+'-01')); }
  recherche = this.etat.filtres().recherche;
  lieu = this.etat.filtres().lieu;
  periode = this.etat.filtres().periode;
  type = this.etat.filtres().type;

  filtrer(): void {
    this.etat.filtres.set({ recherche: this.recherche, lieu: this.lieu, periode: this.periode, type: this.type });
  }

  reinitialiser(): void {
    this.recherche = this.lieu = this.periode = this.type = '';
    this.filtrer();
  }
}
