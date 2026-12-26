import { Component, computed, effect, inject, input, linkedSignal, output, signal } from '@angular/core';
import { Produit } from '../../admin/catalogue.model';
import { CarteMeteoVue } from './carte-meteo';
import { ECHELLES, degrade } from './couches-meteo';
import { IconeMeteo } from './icone-meteo';
import { CarteMeteo, MeteoLieu, MeteoService } from './meteo.service';

const FORMAT_JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric' });
const FORMAT_DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' });

/** Date locale « AAAA-MM-JJ » décalée d'un nombre de jours. */
export function ajouterJours(date: string, jours: number) {
  const d = new Date(`${date}T12:00`);
  d.setDate(d.getDate() + jours);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Jours où le groupe est dans ce lieu : ceux des étapes du circuit, sinon la date de l'activité. */
export function joursSurPlace(p: Produit, lieu: string): string[] {
  if (!p.datePrevue) return [];
  const etapes = (p.etapes ?? []).filter((e) => e.lieu.trim().toLowerCase() === lieu.trim().toLowerCase());
  if (etapes.length) return [...new Set(etapes.map((e) => ajouterJours(p.datePrevue!, e.numeroJour - 1)))].sort();
  return Array.from({ length: p.categorie === 'CIRCUIT' ? p.dureeJours || 1 : 1 }, (_, i) => ajouterJours(p.datePrevue!, i));
}

const POINTS_CARDINAUX = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
export const direction = (degres: number) => POINTS_CARDINAUX[Math.round(degres / 45) % 8];
const nombre = (valeur: number) => valeur.toLocaleString('fr-FR', { maximumFractionDigits: 1 });

type Periode = '24h' | '7j' | 'passe';

/** Section « Météo » de la fiche : carte colorée, détail heure par heure de la ville choisie, et prévisions. */
@Component({
  selector: 'app-meteo-produit',
  imports: [IconeMeteo, CarteMeteoVue],
  templateUrl: './meteo-produit.html',
  styleUrl: './meteo-produit.scss',
})
export class MeteoProduit {
  private readonly service = inject(MeteoService);
  readonly p = input.required<Produit>();
  /** Prévient la fiche, pour son sommaire. */
  readonly disponible = output<boolean>();

  readonly echelles = ECHELLES;
  readonly echelle = signal(ECHELLES[0]);
  readonly legende = computed(() => {
    const etapes = this.echelle().etapes;
    return { fond: degrade(etapes), valeurs: [0, .25, .5, .75, 1].map((t) => Math.round(etapes[0][0] + t * (etapes.at(-1)![0] - etapes[0][0]))) };
  });
  readonly periodes: { cle: Periode; nom: string }[] = [
    { cle: '24h', nom: '24 heures' }, { cle: '7j', nom: '7 jours' }, { cle: 'passe', nom: '7 derniers jours' }];
  readonly periode = signal<Periode>('24h');
  readonly detail = signal(true);
  readonly direction = direction;
  readonly nombre = nombre;
  readonly arrondir = Math.round;

  readonly carte = signal<CarteMeteo | null>(null);
  readonly lieux = signal<MeteoLieu[]>([]);
  /** Ville affichée : d'abord celle du premier jour. */
  readonly choisi = linkedSignal<MeteoLieu | undefined>(() => this.lieux()[0]);
  /** Rang de l'heure affichée ; 0 : maintenant. */
  readonly rang = signal(0);
  readonly heure = computed(() => this.choisi()?.heures[this.rang()]);
  /** La grille et les villes peuvent avoir été lues à une heure d'écart : on suit l'heure, pas le rang. */
  readonly rangCarte = computed(() => {
    const [carte, heure] = [this.carte(), this.heure()?.heure];
    return Math.max(0, carte && heure ? carte.heures.indexOf(heure) : 0);
  });

  private readonly aujourdhui = computed(() => this.choisi()?.heures[0]?.heure.slice(0, 10) ?? '');
  /** Lever et coucher du soleil du jour affiché. */
  readonly soleil = computed(() => {
    const jour = this.choisi()?.jours.find((j) => j.date === this.heure()?.heure.slice(0, 10));
    return jour && { lever: jour.lever.slice(11, 16), coucher: jour.coucher.slice(11, 16) };
  });

  private readonly dates = computed(() => {
    const lieu = this.choisi()?.lieu;
    return lieu ? joursSurPlace(this.p(), lieu) : [];
  });

  /** Sept jours : les passés, ou à partir d'aujourd'hui (de la veille de la visite si elle est plus lointaine). */
  readonly jours = computed(() => {
    const [tous, passe] = [this.choisi()?.jours ?? [], this.periode() === 'passe'];
    const jours = tous.filter((j) => passe === (j.date < this.aujourdhui()));
    const visite = jours.findIndex((j) => this.dates().includes(j.date));
    const debut = visite > 6 ? Math.min(visite - 1, jours.length - 7) : 0;
    return jours.slice(debut, debut + 7).map((j) => ({
      ...j, prevu: this.dates().includes(j.date), label: FORMAT_JOUR.format(new Date(`${j.date}T12:00`)),
    }));
  });

  /** Date de la visite, tant qu'elle est au-delà des prévisions. */
  readonly tropLoin = computed(() => {
    const date = this.dates()[0];
    const fin = this.choisi()?.jours.at(-1)?.date;
    return date && fin && date > fin ? FORMAT_DATE.format(new Date(`${date}T12:00`)) : null;
  });

  constructor() {
    const id = computed(() => this.p().idProduit);
    effect(async () => {
      const demande = id();
      this.lieux.set([]);
      this.rang.set(0);
      const lieux = await this.service.produit(demande);
      if (demande !== id()) return;
      this.lieux.set(lieux);
      this.disponible.emit(lieux.length > 0);
      if (lieux.length && !this.carte()) this.carte.set(await this.service.carte());
    });
  }

  choisirVille(nom: string) { this.choisi.set(this.lieux().find((l) => l.lieu === nom)); }

  avancer(heures: number) {
    this.rang.update((r) => Math.min(Math.max(r + heures, 0), (this.choisi()?.heures.length ?? 1) - 1));
  }

  /** « 19:00 », précédé de « demain » après minuit. */
  libelle(heure: string) { return (heure.slice(0, 10) > this.aujourdhui() ? 'Demain ' : '') + heure.slice(11, 16); }
}
