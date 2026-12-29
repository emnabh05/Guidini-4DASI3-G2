import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type TypePrestation = 'GUIDE' | 'CHAUFFEUR';
export interface Absence { id:number; debut:string; fin:string; motif:string }
export const statutsMission = { BROUILLON: 'En attente', OUVERTE: 'Publiée', ATTRIBUEE: 'En cours',
  TERMINEE: 'Terminée', ANNULEE: 'Annulée' } as const;

export interface MissionMs4 {
  createurId: number;
  id: number;
  titre: string;
  description: string;
  lieu: string;
  dateDebut: string;
  dateFin: string;
  langue: string;
  typePrestation: TypePrestation | null;
  nombreProfessionnels: number;
  dureeInvitationMinutes: number;
  heureDebut: string;
  tarifGuide: number | null;
  tarifChauffeur: number | null;
  nombreGuides: number;
  nombreChauffeurs: number;
  statut: 'BROUILLON' | 'OUVERTE' | 'ATTRIBUEE' | 'TERMINEE' | 'ANNULEE';
}

export type ActionTarif = 'PROPOSER' | 'ACCEPTER' | 'REFUSER' | 'RETIRER';
export interface InvitationMs4 {
  origineInvitation?: 'MANUELLE' | 'AUTOMATIQUE' | 'DEPUIS_OFFRE' | 'SPONTANEE' | null;
  nomCandidat?:string|null;
  message?:string|null;
  offreId?: number|null;
  retenueLe?: string|null;
  selectionAnnulee?: boolean;
  dateExpiration: string | null;
  expireeLe: string | null;
  notifieeLe: string;
  tarifInitial: number | null;
  tarifFinal: number | null;
  attendAgence: boolean;
  historique: { action: ActionTarif; montant: number | null; auteurId: number; horodatage: string }[];
  id: number;
  mission: MissionMs4;
  prestataireId: number;
  typeProfessionnel: TypePrestation | null;
  statut: 'EXPIREE' | 'EN_ATTENTE' | 'EN_NEGOCIATION' | 'RETIREE' | 'NON_RETENUE' | 'ACCEPTEE' | 'REFUSEE' | 'RETENUE' | 'ANNULEE';
  tarifPropose: number | null;
}

export interface Vehicule {
  id?: number;
  marque:string;
  modele:string;
  type:string;
  places:number;
  bagages:number;
  climatisation:boolean;
  disponible:boolean;
  photo:string|null;
}

export interface OffreMs4 {
  vehicule?:Vehicule|null;
  vehicules?:Vehicule[];
  id: number;
  prestataireId: number;
  typePrestation: TypePrestation;
  localisation: string;
  services: string;
  message: string | null;
  tarifPropose: number;
  langue: string;
  disponibleDu: string;
  disponibleAu: string;
  statut: string;
}

export interface ProfilHub extends ProfilOffreMs4 {
  photo?: string | null;
  idUtilisateur: number;
  nom: string;
  prenom: string;
  typeProfessionnel: TypePrestation;
}

export interface ProfilOffreMs4 {
  description: string | null;
  disponibilite: string;
  langues: string | null;
  experienceAns: number | null;
}

@Injectable({ providedIn: 'root' })
export class ApiMs4 {
  private readonly http = inject(HttpClient);
  private readonly planning = '/api/missions/planning';
  absences() { return firstValueFrom(this.http.get<Absence[]>(this.planning)); }
  ajouterAbsence(saisie: Omit<Absence,'id'>) { return firstValueFrom(this.http.post<void>(this.planning,saisie)); }
  retirerAbsence(id:number) { return firstValueFrom(this.http.delete<void>(this.planning+'/'+id)); }
  occupes(debut:string, fin=debut) {
    return firstValueFrom(this.http.get<number[]>(this.planning+'/occupes',{params:{debut,fin}}));
  }
  toutesMissions() { return firstValueFrom(this.http.get<MissionMs4[]>('/api/missions/toutes')); }
  missions() { return firstValueFrom(this.http.get<MissionMs4[]>('/api/missions')); }
  invitations() { return firstValueFrom(this.http.get<InvitationMs4[]>('/api/invitations')); }
  private readonly parc = '/api/offres/vehicules';
  mesVehicules() { return firstValueFrom(this.http.get<Vehicule[]>(this.parc)); }
  enregistrerVehicule(v:Vehicule) {
    return firstValueFrom(v.id == null ? this.http.post<Vehicule[]>(this.parc,v)
      : this.http.put<Vehicule[]>(this.parc+'/'+v.id,v));
  }
  supprimerVehicule(id:number) { return firstValueFrom(this.http.delete<Vehicule[]>(this.parc+'/'+id)); }
  detailOffre(id:number) { return firstValueFrom(this.http.get<OffreMs4>('/api/offres/'+id)); }
  offres() { return firstValueFrom(this.http.get<OffreMs4[]>('/api/offres')); }

  profilProfessionnel(id: number) {
    return firstValueFrom(this.http.get<ProfilOffreMs4>(`/api/utilisateurs/${id}/profil-professionnel`));
  }

  enregistrerMission(saisie: Omit<MissionMs4, 'createurId' | 'id' | 'statut' | 'typePrestation' | 'nombreProfessionnels'>, id?: number) {
    return firstValueFrom(id ? this.http.put<MissionMs4>(`/api/missions/${id}`, saisie)
      : this.http.post<MissionMs4>('/api/missions', saisie));
  }

  changerMission(id: number, action: 'publier' | 'annuler' | 'terminer') {
    return firstValueFrom(this.http.post<MissionMs4>(`/api/missions/${id}/${action}`, null));
  }

  annuaire() {
    return firstValueFrom(this.http.get<ProfilHub[]>('/api/professionnels', { params: { photos: true } }));
  }

  professionnels(type: TypePrestation, langue: string) {
    return firstValueFrom(this.http.get<{ idUtilisateur: number; nom: string; prenom: string; langues: string; experienceAns: number | null }[]>(
      '/api/professionnels', { params: { type, langue } },
    ));
  }

  postuler(missionId:number, tarif:number, motivation:string) {
    return firstValueFrom(this.http.post<InvitationMs4>('/api/invitations/candidatures',
      {tarif, motivation}, {params:{missionId}}));
  }

  inviter(missionId: number, prestataireId: number) {
    return firstValueFrom(this.http.post<InvitationMs4>('/api/invitations', { prestataireId }, { params: { missionId } }));
  }

  inviterAutomatiquement(missionId: number) {
    return firstValueFrom(this.http.post<InvitationMs4[]>('/api/invitations/automatiques', null, { params: { missionId } }));
  }

  selectionner(id: number) {
    return firstValueFrom(this.http.post<InvitationMs4>(`/api/invitations/${id}/selection`, null));
  }

  negocier(invitation: InvitationMs4, action: ActionTarif, montant?: number) {
    return firstValueFrom(this.http.post<InvitationMs4>(`/api/invitations/${invitation.id}/negociation`, {
      action, montant, revision: invitation.historique.length,
    }));
  }

  agence(id: number) {
    return firstValueFrom(this.http.get<{raisonSociale:string}>(`/api/utilisateurs/${id}/prestataire`));
  }

  inviterDepuisOffre(missionId: number, offreId: number, tarif:number) {
    return firstValueFrom(this.http.post<InvitationMs4>('/api/invitations/depuis-offre', null, { params: { missionId, offreId, tarif } }));
  }

  enregistrerOffre(saisie: Omit<OffreMs4, 'id' | 'statut' | 'prestataireId'>, id?: number) {
    return firstValueFrom(id ? this.http.put<OffreMs4>(`/api/offres/${id}`, saisie)
      : this.http.post<OffreMs4>('/api/offres', saisie));
  }

  supprimerOffre(id: number) {
    return firstValueFrom(this.http.delete<void>(`/api/offres/${id}`));
  }
}
