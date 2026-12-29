/** Modèles de l'API ms6-posts (http://localhost:8086). */

export type StatutPost = 'BROUILLON' | 'PUBLIE' | 'ARCHIVE';
export type PorteePosts = 'TOUS' | 'MIENS' | 'AUTRES';

export interface Post {
  idPost: number;
  idAuteur: number;
  auteurNom: string | null;
  auteurPrenom: string | null;
  auteurNomComplet: string;
  auteurRole: string | null;
  auteurInitiales: string;
  titre: string;
  contenu: string;
  imageUrl: string | null;
  dateCreation: string;
  dateModification: string | null;
  statut: StatutPost;
  nombreCommentaires: number;
  nombreLikes: number;
}

export interface PostRequest {
  titre: string;
  contenu: string;
  imageUrl?: string | null;
  statut?: StatutPost;
  auteurNom?: string | null;
  auteurPrenom?: string | null;
  auteurRole?: string | null;
}

export interface PostUpdateRequest {
  titre: string;
  contenu: string;
  imageUrl?: string | null;
}

export interface Commentaire {
  idCommentaire: number;
  idPost: number;
  idAuteur: number;
  auteurNom: string | null;
  auteurPrenom: string | null;
  auteurNomComplet: string;
  auteurRole: string | null;
  auteurInitiales: string;
  contenu: string;
  dateCreation: string;
  idCommentaireParent: number | null;
}

export interface CommentaireRequest {
  contenu: string;
  idCommentaireParent?: number | null;
  auteurNom?: string | null;
  auteurPrenom?: string | null;
  auteurRole?: string | null;
}

export interface UtilisateurPublic {
  idUtilisateur: number;
  nom: string;
  prenom: string;
  role: string;
}

export interface ResumeCommentaires {
  resume: string;
  pointsForts: string[];
  pointsFaibles: string[];
  conseilsPratiques: string[];
}

export interface BrouillonPost {
  titre: string;
  contenu: string;
}
