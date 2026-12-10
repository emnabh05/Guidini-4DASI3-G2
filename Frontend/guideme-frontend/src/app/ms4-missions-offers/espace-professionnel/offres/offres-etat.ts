import { computed, effect, inject, Injectable, signal } from '@angular/core';
import { Session } from '../../../ms1-users/session';
import { ApiMs4, OffreMs4 } from '../../api-ms4';

export type TypeOffre = 'Guide touristique' | 'Chauffeur';
export type StatutOffre = 'Publiée' | 'En attente';

export interface OffreProfessionnelle {
  id: string;
  titre: string;
  type: TypeOffre;
  zone: string;
  description: string;
  langue: string;
  tarif: number;
  debut: string;
  fin: string;
  statut: StatutOffre;
  image: string;
}

@Injectable({ providedIn: 'root' })
export class OffresEtat {
  private readonly api = inject(ApiMs4);
  private readonly session = inject(Session);
  private readonly liste = signal<OffreProfessionnelle[]>([]);
  readonly erreur = signal('');
  readonly offres = this.liste.asReadonly();
  readonly publiees = computed(() => this.offres().filter(({ statut }) => statut === 'Publiée'));

  constructor() {
    effect(() => {
      const token = this.session.token();
      this.liste.set([]);
      this.erreur.set('');
      if (token) {
        void this.api.offres().then((offres) => {
          if (this.session.token() === token) this.liste.set(offres.map(o => this.convertir(o)));
        }).catch(() => {
          if (this.session.token() === token) this.erreur.set('Impossible de charger les offres MS4.');
        });
      }
    });
  }

  async sauvegarder(offre: OffreProfessionnelle) {
    const resultat = await this.api.enregistrerOffre({
      message: offre.titre, services: offre.description, localisation: offre.zone, langue: offre.langue,
      tarifPropose: offre.tarif, disponibleDu: offre.debut, disponibleAu: offre.fin,
      typePrestation: offre.type === 'Chauffeur' ? 'CHAUFFEUR' : 'GUIDE',
    }, offre.id ? Number(offre.id) : undefined);
    const nouvelle = this.convertir(resultat);
    this.liste.update(liste => [nouvelle, ...liste.filter(o => o.id !== nouvelle.id)]);
  }

  async supprimer(id: string) {
    await this.api.supprimerOffre(Number(id));
    this.liste.update(liste => liste.filter(offre => offre.id !== id));
  }

  private convertir(offre: OffreMs4): OffreProfessionnelle {
    const chauffeur = offre.typePrestation === 'CHAUFFEUR';
    return {
      id: String(offre.id), titre: offre.message || offre.services, description: offre.services,
      type: chauffeur ? 'Chauffeur' : 'Guide touristique', zone: offre.localisation, langue: offre.langue,
      tarif: offre.tarifPropose, debut: offre.disponibleDu, fin: offre.disponibleAu,
      statut: offre.statut === 'PUBLIEE' ? 'Publiée' : 'En attente',
      image: chauffeur ? '/images/sahara.jpg' : '/images/carthage.jpg',
    };
  }
}
