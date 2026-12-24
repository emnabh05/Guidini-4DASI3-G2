import { Component, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, firstValueFrom, of } from 'rxjs';
import { MS2_URL } from '../../../ms2-produit-offreTouristique/api';
import { Dialogues } from '../../../core/dialogue/dialogue.service';
import { CatalogueStore } from '../../../ms2-produit-offreTouristique/admin/catalogue.store';

interface Reservation {
  numeroReservation: string;
  typeReservation: 'ACTIVITE' | 'OFFRE';
  idActivite?: number;
  idOffre?: number;
  nombrePlaces: number;
  dateExperience?: string;
  statut: 'EN_ATTENTE_PAIEMENT' | 'CONFIRMEE' | 'ANNULEE' | 'EXPIREE';
}

type Genre = 'activite' | 'circuit' | 'offre';

const GENRES: { cle: Genre; label: string }[] = [
  { cle: 'activite', label: 'Activités' }, { cle: 'circuit', label: 'Circuits' }, { cle: 'offre', label: 'Offres' },
];

const STATUTS = { EN_ATTENTE_PAIEMENT: 'En attente de paiement', CONFIRMEE: 'Confirmée', ANNULEE: 'Annulée', EXPIREE: 'Expirée' };

/** Jour local au format AAAA-MM-JJ (comme les dates renvoyées par les microservices). */
const cle = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Planning administrateur des activités, circuits et offres, avec les réservations de chaque jour. */
@Component({
  selector: 'app-admin-calendrier',
  imports: [RouterLink, FormsModule],
  templateUrl: './calendrier.html',
  styleUrl: './calendrier.scss',
})
export class Calendrier {
  private readonly http = inject(HttpClient);
  private readonly store = inject(CatalogueStore);
  private readonly dialogues = inject(Dialogues);

  readonly semaine = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
  readonly aujourdhui = cle(new Date());
  readonly mois = signal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  readonly choisi = signal(this.aujourdhui);
  private readonly reservations = signal<Reservation[]>([]);
  readonly erreur = signal(false);

  /* Formulaire « ajouter au calendrier » (la date est le jour choisi). */
  readonly produitChoisi = signal<number | null>(null);
  readonly envoi = signal(false);

  constructor() { void this.charger(); }

  private async charger() {
    const liste = await firstValueFrom(this.http.get<Reservation[]>(`${MS2_URL}/reservations`).pipe(catchError(() => of(null))));
    this.erreur.set(!liste);
    this.reservations.set(liste ?? []);
  }

  /** Produits qu'on peut placer sur le jour choisi. */
  readonly programmables = computed(() => this.store.produits().filter((p) => p.statut !== 'ARCHIVEE'));

  async programmer() {
    const id = this.produitChoisi();
    if (id) await this.dater(id, this.choisi(), 'Ajouté au calendrier.');
  }
  async retirer(id: number) {
    const oui = await this.dialogues.confirmer({
      titre: 'Retirer du calendrier ?', message: `« ${this.store.produit(id)?.titre} » ne sera plus daté. Il reste dans le catalogue.`,
      bouton: 'Retirer', danger: true,
    });
    if (oui) await this.dater(id, null, 'Retiré du calendrier.');
  }
  private async dater(id: number, date: string | null, succes: string) {
    this.envoi.set(true);
    await this.store.essayer(() => this.store.fixerDate(id, date), succes);
    this.produitChoisi.set(null);
    this.envoi.set(false);
  }

  readonly titre = computed(() => this.mois().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }));
  readonly titreJour = computed(() => new Date(`${this.choisi()}T00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }));

  readonly genres = GENRES;
  /** Types affichés ; un clic sur la légende les masque ou les réaffiche. */
  readonly visibles = signal<Record<Genre, boolean>>({ activite: true, circuit: true, offre: true });
  basculer(genre: Genre) {
    this.visibles.update((v) => ({ ...v, [genre]: !v[genre] }));
  }

  private couvre(depart: string, duree: number, jour: string) {
    const [a, m, j] = depart.split('-').map(Number);
    return Array.from({ length: duree }, (_, n) => cle(new Date(a, m - 1, j + n))).includes(jour);
  }

  /** Planning d'un jour : activités et circuits à leur date, réservations, offres en cours. */
  private planning(jour: string) {
    const visibles = this.visibles();
    const actives = this.reservations().filter((r) => r.statut === 'CONFIRMEE' || r.statut === 'EN_ATTENTE_PAIEMENT');
    const detail = (liste: Reservation[]) => liste.map((r) => ({ ...r, libelle: STATUTS[r.statut] }));

    const produits = this.store.produits().flatMap((p) => {
      const circuit = p.categorie === 'CIRCUIT';
      const duree = circuit ? Math.max(1, p.dureeJours ?? 1) : 1;
      const date = p.statut !== 'ARCHIVEE' && !!p.datePrevue && this.couvre(p.datePrevue, duree, jour);
      const reservations = actives.filter((r) => r.typeReservation === 'ACTIVITE' && r.idActivite === p.idProduit
        && !!r.dateExperience && this.couvre(r.dateExperience.slice(0, 10), duree, jour));
      if (!date && !reservations.length) return [];
      /* Terminé : le dernier jour (départ + durée) est passé. */
      const depart = date ? p.datePrevue! : reservations[0].dateExperience!.slice(0, 10);
      const [a, m, j] = depart.split('-').map(Number);
      const termine = cle(new Date(a, m - 1, j + duree - 1)) < this.aujourdhui;
      return [{
        cle: `p${p.idProduit}`, idProduit: date ? p.idProduit : 0, genre: (circuit ? 'circuit' : 'activite') as Genre, titre: p.titre,
        lien: ['/admin/catalogue/produits', p.idProduit],
        info: [circuit ? `${duree} jour(s)` : p.dureeMinutes ? `${p.dureeMinutes} min` : '', p.pointRendezVous || p.lieuDepart || p.destination]
          .filter(Boolean).join(' · '),
        programme: (p.etapes ?? []).slice().sort((a, b) => a.numeroJour - b.numeroJour || a.ordre - b.ordre)
          .map((e) => `${circuit ? `J${e.numeroJour} ` : ''}${e.heureDebut ? `${e.heureDebut} ` : ''}${e.lieu}`),
        reservations: detail(reservations), termine,
      }];
    });

    const offres = this.store.offres()
      .flatMap((o) => {
        const reservations = actives.filter((r) => r.typeReservation === 'OFFRE' && r.idOffre === o.idOffre && r.dateExperience?.startsWith(jour));
        const enCours = o.statut === 'PUBLIEE' && !!o.dateDebut && !!o.dateFin && o.dateDebut <= jour && jour <= o.dateFin;
        return enCours || reservations.length ? [{ cle: `o${o.idOffre}`, idProduit: 0, genre: 'offre' as Genre, titre: o.titre,
          lien: ['/admin/catalogue/offres', o.idOffre, 'modifier'], info: `Du ${o.dateDebut} au ${o.dateFin}`,
          programme: this.store.produits().filter((p) => o.produitIds.includes(p.idProduit)).map((p) => p.titre),
          reservations: detail(reservations), termine: !!o.dateFin && o.dateFin < this.aujourdhui }] : [];
      });

    return [...produits, ...offres]
      .filter((e) => visibles[e.genre])
      .sort((a, b) => Number(a.genre === 'offre') - Number(b.genre === 'offre'));
  }

  /** Six semaines complètes à partir du lundi précédant le 1er du mois. */
  readonly jours = computed(() => {
    const premier = this.mois();
    const decalage = (premier.getDay() + 6) % 7;
    return Array.from({ length: 42 }, (_, i) => {
      const date = new Date(premier.getFullYear(), premier.getMonth(), 1 - decalage + i);
      const jour = cle(date);
      const entrees = this.planning(jour);
      return {
        jour,
        numero: date.getDate(),
        horsMois: date.getMonth() !== premier.getMonth(),
        entrees: entrees.slice(0, 3),
        autres: Math.max(0, entrees.length - 3),
      };
    });
  });

  readonly detail = computed(() => this.planning(this.choisi()));

  changerMois(pas: number) {
    const m = this.mois();
    this.mois.set(new Date(m.getFullYear(), m.getMonth() + pas, 1));
  }
  revenirAujourdhui() {
    this.mois.set(new Date(new Date().getFullYear(), new Date().getMonth(), 1));
    this.choisi.set(this.aujourdhui);
  }
}
