import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { Session } from '../../../ms1-users/session';
import { RouterLink } from '@angular/router';
import { OffresEtat } from '../offres/offres-etat';
import { IconesProfessionnelles, MissionsEtat } from '../partage/missions-etat';
import { PanneauProfessionnel } from '../partage/panneau-professionnel';

@Component({
  selector: 'app-accueil-professionnel',
  imports: [NgTemplateOutlet, RouterLink, PanneauProfessionnel],
  templateUrl: './accueil-professionnel.html',
})
export class AccueilProfessionnel {
  readonly session = inject(Session);
  readonly etat = inject(MissionsEtat);
  readonly offresEtat = inject(OffresEtat);
  readonly icones = IconesProfessionnelles;
  readonly terminees = computed(() => this.etat.engagements().filter(e => e.statut === 'Terminée').length);
  readonly missionsDuMoment = computed(() => this.etat.actives().slice(0,3));
  readonly rubriquesProfil = ['Informations personnelles', 'Compétences & langues', 'Disponibilités', 'Documents'];
}
