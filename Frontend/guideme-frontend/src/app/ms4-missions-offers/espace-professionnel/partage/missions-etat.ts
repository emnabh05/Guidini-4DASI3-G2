import { suivi } from './suivi-mission';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { DelaiInvitation } from '../../delai-invitation';
import { ApiMs4, InvitationMs4, MissionMs4 } from '../../api-ms4';
import { Session } from '../../../ms1-users/session';
import { NotificationsService } from '../../../ms7-complaints-notifications/notifications.service';

function normaliser(texte: string): string {
  return texte.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}


export const IconesProfessionnelles: Record<string, string> = {
    home: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
    brief: 'M3 8h18v12H3zM8 8V5h8v3M3 13h18M11 13v2h2v-2',
    calendar: 'M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M8 14h2m4 0h2m-8 3h2',
    bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9m-8 12a2 2 0 0 0 4 0',
    mail: 'M3 5h18v14H3zM3 6l9 7 9-7',
    chevron: 'm6 9 6 6 6-6',
    search: 'M15 15l5 5M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0z',
    pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
    filter: 'M3 4h18l-7 8v6l-4 2v-8z',
    people: 'M15 20v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2m18 0v-2a4 4 0 0 0-3-4M12 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0zm5-3a3 3 0 0 1 0 6',
    car: 'M4 11l2-5h12l2 5v7H4zM4 14h16M5 18v2m14-2v2M8 16h.01M16 16h.01',
    heart: 'M20.8 5.5a5.3 5.3 0 0 0-7.5 0L12 6.8l-1.3-1.3a5.3 5.3 0 0 0-7.5 7.5l1.3 1.3L12 21l7.5-6.7 1.3-1.3a5.3 5.3 0 0 0 0-7.5z',
    send: 'm22 2-7 20-4-9-9-4 20-7zM22 2 11 13',
    check: 'm5 12 4 4L19 6',
    close: 'm6 6 12 12M18 6 6 18',
    arrow: 'M4 12h16m-6-6 6 6-6 6',
    star: 'm12 2 3 6.7 7 .9-5 5 1.2 7.1-6.2-3.4L5.8 22 7 14.6 2 9.6l7-.9z',
    person: 'M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 22v-2a8 8 0 0 1 16 0v2',
  };

export interface Mission {
  source: MissionMs4;
  id: number;
  invitationId?: number;
  titre: string;
  lieu: string;
  dates: string;
  mois: string;
  type: string;
  effectif: string;
  image: string;
  invitation?: InvitationMs4;
  description: string;
  statutInvitation?: InvitationMs4['statut'];
}

@Injectable()
export class MissionsEtat {
  private readonly api = inject(ApiMs4);
  private readonly session = inject(Session);
  private readonly notifications = inject(NotificationsService);
  private readonly formatNombre = new Intl.NumberFormat('fr-TN');
  private readonly formatDate = new Intl.DateTimeFormat('fr-TN', { dateStyle: 'medium', timeZone: 'UTC' });
  readonly missions = signal<Mission[]>([]);
  readonly invitations = signal<Mission[]>([]);
  readonly favoris = signal<ReadonlySet<number>>(new Set());
  readonly delai = inject(DelaiInvitation);
  private readonly minute = computed(() => Math.floor(this.delai.maintenant()/60000)*60000);
  readonly engagements = computed(() => {
    const maintenant = this.minute();
    return this.invitations().flatMap(mission => {
      const invitation = mission.invitation;
      if (!invitation) return [];
      const infos = suivi(invitation, maintenant);
      return infos ? [{mission,invitation,...infos}] : [];
    }).sort((a,b) => a.invitation.mission.dateDebut.localeCompare(b.invitation.mission.dateDebut));
  });
  readonly actives = computed(() => this.engagements().filter(x => x.statut === 'À venir' || x.statut === 'En cours'));
  readonly recues = computed(() => this.invitations().filter(m => m.invitation?.origineInvitation !== 'SPONTANEE'));
  readonly candidatures = computed(() => this.invitations().filter(m => m.invitation?.origineInvitation === 'SPONTANEE'));
  readonly aRepondre = computed(() => this.recues().filter(i => i.invitation?.mission.statut === 'OUVERTE' && !i.invitation.attendAgence && !this.delai.expiree(i.invitation) &&
    (i.statutInvitation === 'EN_ATTENTE' || i.statutInvitation === 'EN_NEGOCIATION')));
  readonly enAttente = computed(() => this.aRepondre().length);
  readonly derniereInvitation = computed(() => this.aRepondre()
    .filter(m => m.statutInvitation === 'EN_ATTENTE')
    .sort((a, b) => Date.parse(b.invitation!.notifieeLe) - Date.parse(a.invitation!.notifieeLe))[0]);
  readonly message = signal('');
  readonly filtres = signal({ recherche: '', lieu: '', periode: '', type: '' });
  readonly resultats = computed(() => {
    const { recherche, lieu, periode, type } = this.filtres();
    return this.missions().filter((mission) =>
      normaliser(mission.titre + ' ' + mission.lieu).includes(normaliser(recherche)) &&
      (!lieu || mission.lieu === lieu) && (!periode || mission.mois === periode) &&
      (!type || mission.type === type || mission.type === 'Guide et chauffeur'),
    );
  });

  readonly action = signal<{ mission: Mission; type: 'details' } | null>(null);
  readonly chargement = signal(true);
  private lecture = 0;

  constructor() {
    effect(() => {
      const token = this.session.token();
      this.notifications.liste();
      if (token) void this.charger(token);
      else {
        this.missions.set([]);
        this.invitations.set([]);
      }
    });
  }

  async charger(token = this.session.token()) {
    const lecture = ++this.lecture;
    try {
      const [missions, invitations] = await Promise.all([this.api.missions(), this.api.invitations()]);
      if (lecture !== this.lecture || this.session.token() !== token) return;
      const retenues = new Set(invitations.filter(i => i.statut === 'RETENUE').map(i => i.mission.id));
      this.missions.set(missions.filter(m => !retenues.has(m.id)).map(m => this.convertir(m)));
      this.invitations.set(invitations.map(i => this.convertir(i.mission, i)));
    } catch {
      if (this.session.token() === token) {
        this.message.set('Impossible de charger les missions et les invitations. Vérifiez votre connexion.');
      }
    } finally {
      if (lecture === this.lecture) this.chargement.set(false);
    }
  }

  basculerFavori(id: number): void {
    const suivants = new Set(this.favoris());
    if (!suivants.delete(id)) suivants.add(id);
    this.favoris.set(suivants);
  }

  ouvrir(mission: Mission, type: 'details'): void {
    this.action.set({ mission, type });
  }

  montant(valeur: number): string {
    return this.formatNombre.format(valeur) + ' DT';
  }

  private convertir(mission: MissionMs4, invitation?: InvitationMs4): Mission {
    const metier = invitation?.typeProfessionnel ?? mission.typePrestation;
    return {
      source:mission, id: mission.id, invitationId: invitation?.id, titre: mission.titre, lieu: mission.lieu,
      dates: this.formatDate.formatRange(new Date(mission.dateDebut), new Date(mission.dateFin))
        + ' · ' + mission.heureDebut.slice(0, 5) + ' (Tunis)',
      mois: mission.dateDebut.slice(0, 7),
      type: metier === 'GUIDE' ? 'Guide touristique'
        : metier === 'CHAUFFEUR' ? 'Chauffeur' : 'Guide et chauffeur',
      effectif: `${mission.nombreProfessionnels} poste(s)`,
      image: metier === 'GUIDE' ? '/images/carthage.jpg' : '/images/sahara.jpg',
      invitation, description: mission.description, statutInvitation: invitation?.statut,
    };
  }
}
