import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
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
  readonly etat = inject(MissionsEtat);
  readonly offresEtat = inject(OffresEtat);
  readonly icones = IconesProfessionnelles;
  readonly missionsDuMoment = computed(() => this.etat.invitations().filter(i =>
    i.statutInvitation === 'RETENUE' || (i.invitation && !this.etat.delai.expiree(i.invitation) &&
      (i.statutInvitation === 'EN_ATTENTE' || i.statutInvitation === 'EN_NEGOCIATION')),
  ).map(mission => ({ mission, statut: mission.statutInvitation === 'RETENUE' ? 'En cours' : 'En attente' })));
  readonly rubriquesProfil = ['Informations personnelles', 'Compétences & langues', 'Disponibilités', 'Documents'];
}
