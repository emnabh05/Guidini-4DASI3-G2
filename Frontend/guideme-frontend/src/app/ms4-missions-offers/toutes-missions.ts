import { Component, computed, inject, resource, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { Session } from '../ms1-users/session';
import { ApiMs4, MissionMs4 } from './api-ms4';

@Component({
  selector: 'app-toutes-missions',
  imports: [DatePipe, RouterLink],
  templateUrl: './toutes-missions.html',
  styleUrl: './toutes-missions.scss',
})
export class ToutesMissions {
  private readonly api = inject(ApiMs4);
  private readonly session = inject(Session);
  readonly liste = resource({loader: () => this.api.toutesMissions(), defaultValue: []});
  readonly recherche = signal('');
  readonly auteur = signal('');
  readonly statut = signal('');
  readonly libelles: Record<MissionMs4['statut'],string> = {
    BROUILLON: 'Brouillon', OUVERTE: 'Publiée', ATTRIBUEE: 'Attribuée', TERMINEE: 'Terminée', ANNULEE: 'Annulée'
  };
  readonly statuts = Object.entries(this.libelles);
  readonly missions = computed(() => this.liste.error() ? [] : this.liste.value());
  readonly ids = computed(() => [...new Set(this.missions().map(m => m.createurId))].sort((a,b) => a-b));
  readonly agences = resource({
    params: () => this.ids(),
    loader: async ({params}) => {
      const noms = new Map<number,string>();
      for (const id of params) {
        if (id === this.session.utilisateur()?.id) continue;
        try {
          const agence = await this.api.agence(id);
          if (agence?.raisonSociale) noms.set(id, agence.raisonSociale);
        } catch { /* Le numéro du compte reste disponible. */ }
      }
      return noms;
    }
  });
  nom(id: number) {
    if (id === this.session.utilisateur()?.id) return 'Mon compte';
    return (this.agences.value()?.get(id) || 'Compte') + ' n°' + id;
  }
  readonly resultats = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    return this.missions().filter(m =>
      (!this.statut() || m.statut === this.statut()) &&
      (!this.auteur() || String(m.createurId) === this.auteur()) &&
      (!q || [m.titre, m.lieu, this.nom(m.createurId)].join(' ').toLowerCase().includes(q))
    ).sort((a,b) => b.id - a.id);
  });
}
