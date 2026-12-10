import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import {
  Commentaire,
  CommentaireRequest,
  PorteePosts,
  Post,
  PostRequest,
  PostUpdateRequest,
  StatutPost,
  UtilisateurPublic,
} from './post.model';

/** Adresse du microservice ms6-posts. */
export const MS6_API = 'http://localhost:8086/api';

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
    const headers = this.entetes(options?.viewerId);
    return this.http.get<Post[]>(`${MS6_API}/posts`, { params, headers });
  }

  getPostsAuteur(idAuteur: number, viewerId?: number | null): Observable<Post[]> {
    let params = new HttpParams();
    if (viewerId != null) params = params.set('viewerId', String(viewerId));
    return this.http.get<Post[]>(`${MS6_API}/posts/auteur/${idAuteur}`, {
      params,
      headers: this.entetes(viewerId),
    });
  }

  getPost(id: number, viewerId?: number | null): Observable<Post> {
    let params = new HttpParams();
    if (viewerId != null) params = params.set('viewerId', String(viewerId));
    return this.http.get<Post>(`${MS6_API}/posts/${id}`, {
      params,
      headers: this.entetes(viewerId),
    });
  }

  creerPost(req: PostRequest): Observable<Post> {
    return this.http.post<Post>(`${MS6_API}/posts`, req, {
      headers: this.entetes(req.idAuteur, req.auteurRole),
    });
  }

  modifierPost(id: number, req: PostUpdateRequest, demandeurId?: number | null): Observable<Post> {
    return this.http.put<Post>(`${MS6_API}/posts/${id}`, req, {
      headers: this.entetes(demandeurId),
    });
  }

  changerStatut(id: number, statut: StatutPost, demandeurId?: number | null): Observable<Post> {
    return this.http.patch<Post>(`${MS6_API}/posts/${id}/statut`, { statut }, {
      headers: this.entetes(demandeurId),
    });
  }

  supprimerPost(id: number, demandeurId?: number | null, role?: string | null): Observable<void> {
    return this.http.delete<void>(`${MS6_API}/posts/${id}`, {
      headers: this.entetes(demandeurId, role),
    });
  }

  // ---------- commentaires ----------
  getCommentaires(idPost: number): Observable<Commentaire[]> {
    return this.http.get<Commentaire[]>(`${MS6_API}/posts/${idPost}/commentaires`);
  }

  commenter(idPost: number, req: CommentaireRequest): Observable<Commentaire> {
    return this.http.post<Commentaire>(`${MS6_API}/posts/${idPost}/commentaires`, req, {
      headers: this.entetes(req.idAuteur, req.auteurRole),
    });
  }

  modifierCommentaire(id: number, contenu: string, demandeurId?: number | null): Observable<Commentaire> {
    return this.http.put<Commentaire>(`${MS6_API}/commentaires/${id}`, { contenu }, {
      headers: this.entetes(demandeurId),
    });
  }

  supprimerCommentaire(id: number, demandeurId?: number | null, role?: string | null): Observable<void> {
    return this.http.delete<void>(`${MS6_API}/commentaires/${id}`, {
      headers: this.entetes(demandeurId, role),
    });
  }

  // ---------- utilisateur (ms1-users via proxy) ----------
  getUtilisateur(id: number): Observable<UtilisateurPublic | null> {
    return this.http.get<UtilisateurPublic>(`/api/utilisateurs/${id}`).pipe(
      catchError(() => of(null)),
    );
  }

  private entetes(userId?: number | null, role?: string | null): HttpHeaders | undefined {
    let headers = new HttpHeaders();
    if (userId != null) headers = headers.set('X-User-Id', String(userId));
    if (role) headers = headers.set('X-User-Role', role);
    return headers.keys().length > 0 ? headers : undefined;
  }
}

/** Transforme une erreur HTTP en message lisible (format ErrorResponse du backend). */
export function messageErreur(err: unknown): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Le service Publications (ms6, port 8086) est injoignable.';
    return err.error?.message ?? `Erreur ${err.status}`;
  }
  return 'Erreur inattendue';
}
