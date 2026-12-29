import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import {
  BrouillonPost,
  Commentaire,
  CommentaireRequest,
  PorteePosts,
  Post,
  PostRequest,
  PostUpdateRequest,
  ResumeCommentaires,
  StatutPost,
  UtilisateurPublic,
} from './post.model';

/** Adresse de MS6 via l'API Gateway (port 8080) : JWT validé puis X-User-Id / X-User-Role injectés. */
export const MS6_API = 'http://localhost:8080/api';

@Injectable({ providedIn: 'root' })
export class PostService {
  private readonly http = inject(HttpClient);

  // ---------- posts ----------
  getPosts(options?: {
    statut?: StatutPost | null;
    viewerId?: number | null;
    portee?: PorteePosts;
  }): Observable<Post[]> {
    let params = new HttpParams();
    if (options?.statut) params = params.set('statut', options.statut);
    if (options?.viewerId != null) params = params.set('viewerId', String(options.viewerId));
    if (options?.portee) params = params.set('portee', options.portee);
    return this.http.get<Post[]>(`${MS6_API}/posts`, { params });
  }

  getPostsAuteur(idAuteur: number, viewerId?: number | null): Observable<Post[]> {
    let params = new HttpParams();
    if (viewerId != null) params = params.set('viewerId', String(viewerId));
    return this.http.get<Post[]>(`${MS6_API}/posts/auteur/${idAuteur}`, { params });
  }

  getPost(id: number, viewerId?: number | null): Observable<Post> {
    let params = new HttpParams();
    if (viewerId != null) params = params.set('viewerId', String(viewerId));
    return this.http.get<Post>(`${MS6_API}/posts/${id}`, { params });
  }

  creerPost(req: PostRequest): Observable<Post> {
    return this.http.post<Post>(`${MS6_API}/posts`, req);
  }

  uploadImage(file: File): Observable<{ url: string }> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<{ url: string }>(`${MS6_API}/posts/images`, formData);
  }

  modifierPost(id: number, req: PostUpdateRequest): Observable<Post> {
    return this.http.put<Post>(`${MS6_API}/posts/${id}`, req);
  }

  changerStatut(id: number, statut: StatutPost): Observable<Post> {
    return this.http.patch<Post>(`${MS6_API}/posts/${id}/statut`, { statut });
  }

  supprimerPost(id: number): Observable<void> {
    return this.http.delete<void>(`${MS6_API}/posts/${id}`);
  }

  likerPost(id: number): Observable<Post> {
    return this.http.post<Post>(`${MS6_API}/posts/${id}/like`, {});
  }

  retirerLike(id: number): Observable<Post> {
    return this.http.delete<Post>(`${MS6_API}/posts/${id}/like`);
  }

  traduirePost(id: number, langue: 'en' | 'fr' | 'ar' | 'zh'): Observable<{ titre: string; contenu: string; langue: string }> {
    return this.http.post<{ titre: string; contenu: string; langue: string }>(
      `${MS6_API}/posts/${id}/traduire`,
      { langue },
    );
  }

  resumerPost(id: number): Observable<ResumeCommentaires> {
    return this.http.post<ResumeCommentaires>(`${MS6_API}/posts/${id}/resumer`, {});
  }

  resumerCommentaires(id: number): Observable<ResumeCommentaires> {
    return this.http.post<ResumeCommentaires>(`${MS6_API}/posts/${id}/resumer-commentaires`, {});
  }

  genererBrouillon(idee: string): Observable<BrouillonPost> {
    return this.http.post<BrouillonPost>(`${MS6_API}/posts/generer-brouillon`, { idee });
  }

  // ---------- commentaires ----------
  getCommentaires(idPost: number): Observable<Commentaire[]> {
    return this.http.get<Commentaire[]>(`${MS6_API}/posts/${idPost}/commentaires`);
  }

  commenter(idPost: number, req: CommentaireRequest): Observable<Commentaire> {
    return this.http.post<Commentaire>(`${MS6_API}/posts/${idPost}/commentaires`, req);
  }

  modifierCommentaire(id: number, contenu: string): Observable<Commentaire> {
    return this.http.put<Commentaire>(`${MS6_API}/commentaires/${id}`, { contenu });
  }

  supprimerCommentaire(id: number): Observable<void> {
    return this.http.delete<void>(`${MS6_API}/commentaires/${id}`);
  }

  // ---------- utilisateur (ms1-users via Gateway) ----------
  getUtilisateur(id: number): Observable<UtilisateurPublic | null> {
    return this.http.get<UtilisateurPublic>(`${MS6_API}/utilisateurs/${id}`).pipe(
      catchError(() => of(null)),
    );
  }
}

/** Transforme une erreur HTTP en message lisible (Gateway ou ErrorResponse du backend). */
export function messageErreur(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return "L'API Gateway (port 8080) ou le service Publications (ms6) est injoignable.";
    if (err.status === 401) return 'Connectez-vous pour effectuer cette action.';
    if (err.status === 403) return err.error?.message ?? err.error?.detail ?? "Action non autorisée.";
    return err.error?.message ?? err.error?.detail ?? `Erreur ${err.status}`;
  }
  return 'Erreur inattendue';
}
