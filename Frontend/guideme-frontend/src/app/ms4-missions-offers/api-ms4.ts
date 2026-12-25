import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';

export type TypePrestation = 'GUIDE' | 'CHAUFFEUR';
export interface MissionMs4 {
  id: number;
  titre: string;
  description: string;
  lieu: string;
  dateDebut: string;
  dateFin: string;
  langue: string;
  typePrestation: TypePrestation | null;
  nombreProfessionnels: number;
  nombreGuides: number;
  nombreChauffeurs: number;
  statut: 'BROUILLON' | 'OUVERTE' | 'ATTRIBUEE' | 'TERMINEE' | 'ANNULEE';
}

export interface InvitationMs4 {
  id: number;
  mission: MissionMs4;
  prestataireId: number;
  typeProfessionnel: TypePrestation | null;
  statut: 'EN_ATTENTE' | 'ACCEPTEE' | 'REFUSEE' | 'RETENUE' | 'ANNULEE';
  tarifPropose: number | null;
}

export interface OffreMs4 {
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

export interface ProfilOffreMs4 {
  description: string | null;
  disponibilite: string;
  langues: string | null;
  experienceAns: number | null;
}

@Injectable({ providedIn: 'root' })
export class ApiMs4 {
  private readonly http = inject(HttpClient);
  missions() { return firstValueFrom(this.http.get<MissionMs4[]>('/api/missions')); }
  invitations() { return firstValueFrom(this.http.get<InvitationMs4[]>('/api/invitations')); }
  offres() { return firstValueFrom(this.http.get<OffreMs4[]>('/api/offres')); }

  profilProfessionnel(id: number) {
    return firstValueFrom(this.http.get<ProfilOffreMs4>(`/api/utilisateurs/${id}/profil-professionnel`));
  }

  enregistrerMission(saisie: Omit<MissionMs4, 'id' | 'statut' | 'typePrestation' | 'nombreProfessionnels'>, id?: number) {
    return firstValueFrom(id ? this.http.put<MissionMs4>(`/api/missions/${id}`, saisie)
      : this.http.post<MissionMs4>('/api/missions', saisie));
  }

  changerMission(id: number, action: 'publier' | 'annuler' | 'terminer') {
    return firstValueFrom(this.http.post<MissionMs4>(`/api/missions/${id}/${action}`, null));
  }

  professionnels(type: TypePrestation, langue: string) {
    return firstValueFrom(this.http.get<{ idUtilisateur: number; nom: string; prenom: string; langues: string; experienceAns: number | null }[]>(
      '/api/professionnels', { params: { type, langue } },
    ));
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

  repondre(id: number, statut: 'ACCEPTEE' | 'REFUSEE', tarifPropose?: number) {
    return firstValueFrom(this.http.post<InvitationMs4>(`/api/invitations/${id}/reponse`, { statut, tarifPropose }));
  }

  inviterDepuisOffre(missionId: number, offreId: number) {
    return firstValueFrom(this.http.post<InvitationMs4>('/api/invitations/depuis-offre', null, { params: { missionId, offreId } }));
  }

  enregistrerOffre(saisie: Omit<OffreMs4, 'id' | 'statut' | 'prestataireId'>, id?: number) {
    return firstValueFrom(id ? this.http.put<OffreMs4>(`/api/offres/${id}`, saisie)
      : this.http.post<OffreMs4>('/api/offres', saisie));
  }

  supprimerOffre(id: number) {
    return firstValueFrom(this.http.delete<void>(`/api/offres/${id}`));
  }
}
