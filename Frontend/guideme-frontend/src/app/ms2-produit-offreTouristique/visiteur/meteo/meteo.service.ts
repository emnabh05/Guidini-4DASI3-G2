import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { MS2_URL } from '../../api';

export interface HeureMeteo {
  heure: string; temperature: number; ressenti: number; description: string; icone: string; pluie: number; risquePluie: number;
  vent: number; directionVent: number; humidite: number; nuages: number; pression: number;
}
export interface JourMeteo {
  date: string; min: number; max: number; description: string; icone: string; risquePluie: number; pluie: number; vent: number;
  lever: string; coucher: string;
}
export interface MeteoLieu {
  lieu: string; latitude: number; longitude: number; temperature: number; ressenti: number; description: string; icone: string;
  humidite: number; vent: number; heures: HeureMeteo[]; jours: JourMeteo[];
}
export type Couche = 'temperature' | 'pluie' | 'pression' | 'vent' | 'nuages';
/** Grille de MS2 : une valeur par heure et par point (du sud au nord, puis d'ouest en est). */
export interface CarteMeteo { latitudes: number[]; longitudes: number[]; heures: string[]; couches: Record<Couche, number[][]>; }

/** MS2 garde la météo 30 minutes : inutile de la redemander plus souvent. */
const FRAICHEUR_MS = 30 * 60_000;
const cle = (lieu: string) => lieu.trim().toLowerCase();

/** Météo fournie par MS2 (Open-Meteo). En cas de panne, rien ne s'affiche : la page reste normale. */
@Injectable({ providedIn: 'root' })
export class MeteoService {
  private readonly http = inject(HttpClient);
  private readonly destinations = signal<Record<string, MeteoLieu>>({});
  private demandeLe = 0;

  /** Météo actuelle d'une destination du catalogue, si elle est connue. */
  destination(lieu: string): MeteoLieu | undefined { return this.destinations()[cle(lieu)]; }

  /** Une seule demande pour toutes les cartes affichées. */
  chargerDestinations() {
    if (Date.now() - this.demandeLe < FRAICHEUR_MS) return;
    this.demandeLe = Date.now();
    this.http.get<MeteoLieu[]>(`${MS2_URL}/produits/meteo`).subscribe({
      next: (liste) => this.destinations.set(Object.fromEntries(liste.map((m) => [cle(m.lieu), m]))),
      error: () => { this.demandeLe = 0; },
    });
  }

  private readonly produits = new Map<number, { le: number; reponse: Promise<MeteoLieu[]> }>();

  /** Demande partagée : la carte de la fiche et la météo utilisent les mêmes villes. */
  produit(idProduit: number): Promise<MeteoLieu[]> {
    const connue = this.produits.get(idProduit);
    if (connue && Date.now() - connue.le < 60_000) return connue.reponse;
    const reponse = firstValueFrom(this.http.get<MeteoLieu[]>(`${MS2_URL}/produits/meteo?idProduit=${idProduit}`)).catch(() => []);
    this.produits.set(idProduit, { le: Date.now(), reponse });
    return reponse;
  }

  carte() {
    return firstValueFrom(this.http.get<CarteMeteo>(`${MS2_URL}/produits/meteo-carte`)).catch(() => null);
  }
}
