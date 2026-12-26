import { Injectable, inject } from '@angular/core';
import { HttpBackend, HttpClient, HttpParams } from '@angular/common/http';
import { Observable, catchError, map, of } from 'rxjs';
import { Position } from './carte-lieux';

interface Reponse { name?: string; address?: Record<string, string>; }

/** Nom du lieu situé à une position (Nominatim, OpenStreetMap). Vide si le service ne le connaît pas. */
@Injectable({ providedIn: 'root' })
export class NomLieu {
  /** Sans intercepteur : le jeton de connexion ne doit jamais partir vers un service extérieur. */
  private readonly http = new HttpClient(inject(HttpBackend));

  /** Position d'un lieu en Tunisie d'après son nom ; null s'il est introuvable. */
  situer(nom: string): Observable<Position | null> {
    const params = new HttpParams({ fromObject: { q: nom, format: 'jsonv2', limit: 1, countrycodes: 'tn', 'accept-language': 'fr' } });
    return this.http.get<{ lat: string; lon: string }[]>('https://nominatim.openstreetmap.org/search', { params }).pipe(
      map(([l]) => (l ? { latitude: Number(Number(l.lat).toFixed(6)), longitude: Number(Number(l.lon).toFixed(6)) } : null)),
      catchError(() => of(null)),
    );
  }

  chercher(p: Position): Observable<string> {
    const params = new HttpParams({ fromObject: { lat: p.latitude, lon: p.longitude, format: 'jsonv2', zoom: 17, 'accept-language': 'fr' } });
    return this.http.get<Reponse>('https://nominatim.openstreetmap.org/reverse', { params }).pipe(
      map((r) => {
        const a = r.address ?? {};
        const ville = a['city'] ?? a['town'] ?? a['village'] ?? a['municipality'] ?? a['county'] ?? a['state'];
        return [...new Set([r.name || a['road'] || a['suburb'], ville].filter(Boolean))].join(', ').slice(0, 200);
      }),
      catchError(() => of('')),
    );
  }
}
