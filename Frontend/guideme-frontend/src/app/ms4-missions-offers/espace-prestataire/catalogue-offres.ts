import { Component, computed, inject, input, output, signal } from '@angular/core';
import { disponibilites } from './disponibilites';
import { FormsModule } from '@angular/forms';
import { ApiMs4, OffreMs4 } from '../api-ms4';
import { Session } from '../../ms1-users/session';

const dates = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const initial = { type: '', destination: '', langue: '', prix: '', date: '' };
const normaliser = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
type Profil = Awaited<ReturnType<ApiMs4['professionnels']>>[number];

@Component({
  selector: 'app-catalogue-offres',
  imports: [FormsModule],
  templateUrl: './catalogue-offres.html',
  styleUrl: './catalogue-offres.scss',
})
export class CatalogueOffres {
  readonly offres = input.required<OffreMs4[]>();
  readonly chargement = input.required<boolean>();
  readonly message = input.required<string>();
  readonly ouvrir = output<OffreMs4>();
  readonly recherche = signal('');
  readonly profils = signal(new Map<number, Profil>());
  readonly destinations = computed(() => [...new Set(this.offres().map(o => o.localisation))].sort());
  readonly langues = computed(() => [...new Set(this.offres().map(o => o.langue))].sort());
  readonly filtres = signal(initial);
  readonly planning = disponibilites(() => {
    const date = this.filtres().date;
    return date ? {debut:date,fin:date} : undefined;
  });
  saisie = { ...initial };
  readonly favorisSeuls = signal(false);
  private readonly cle = 'guidini.offres.' + inject(Session).utilisateur()?.id;
  readonly favoris = signal(new Set<number>());

  constructor() {
    const api = inject(ApiMs4);
    for (const type of ['GUIDE', 'CHAUFFEUR'] as const) {
      api.professionnels(type, '').then(liste => {
        this.profils.update(avant => {
          const profils = new Map(avant);
          for (const p of liste) profils.set(p.idUtilisateur, p);
          return profils;
        });
      }).catch(() => { /* Les offres restent accessibles sans annuaire. */ });
    }
    try {
      this.favoris.set(new Set(JSON.parse(localStorage.getItem(this.cle) ?? '[]')));
    } catch { /* Stockage indisponible */ }
  }

  basculer(id: number) {
    const ids = new Set(this.favoris());
    if (ids.has(id)) ids.delete(id);
    else ids.add(id);
    this.favoris.set(ids);
    try { localStorage.setItem(this.cle, JSON.stringify([...ids])); }
    catch { /* Favoris conservés en mémoire */ }
  }

  appliquer() { this.filtres.set({ ...this.saisie }); }

  effacer() {
    this.saisie = { ...initial };
    this.filtres.set(initial);
    this.recherche.set('');
    this.favorisSeuls.set(false);
  }

  readonly resultats = computed(() => {
    const termes = normaliser(this.recherche().trim()).split(/\s+/);
    const f = this.filtres();
    const liste = this.offres().filter(o => {
      const p = this.profils().get(o.prestataireId);
      const texte = normaliser([o.services, o.typePrestation, o.localisation, o.langue, o.vehicule?.marque, o.vehicule?.modele, o.vehicule?.type, p?.prenom, p?.nom].join(' '));
      return this.planning.libre(o.prestataireId) && (!this.favorisSeuls() || this.favoris().has(o.id))
        && (!f.type || o.typePrestation === f.type)
        && (!f.destination || o.localisation === f.destination)
        && (!f.langue || o.langue === f.langue)
        && (!f.date || (o.disponibleDu <= f.date && o.disponibleAu >= f.date))
        && termes.every(t => texte.includes(t));
    });
    if (f.prix) return liste.sort((a,b) => (a.tarifPropose - b.tarifPropose) * Number(f.prix));
    // Alterner les métiers pour rendre les deux catégories visibles dès la première ligne.
    const guides = liste.filter(o => o.typePrestation === 'GUIDE');
    const chauffeurs = liste.filter(o => o.typePrestation === 'CHAUFFEUR');
    const cartes: OffreMs4[] = [];
    for (let i = 0; i < Math.max(guides.length, chauffeurs.length); i++) {
      if (guides[i]) cartes.push(guides[i]);
      if (chauffeurs[i]) cartes.push(chauffeurs[i]);
    }
    return cartes;
  });

  periode(o: OffreMs4) {
    return dates.formatRange(new Date(o.disponibleDu), new Date(o.disponibleAu));
  }

  // Conserver la même illustration pour chaque offre après filtrage ou tri.
  readonly illustrations = computed(() => {
    const rang = { GUIDE: 0, CHAUFFEUR: 0 };
    const positions = new Map<number, string>();
    for (const offre of this.offres()) {
      const colonne = offre.typePrestation === 'GUIDE' ? 'left ' : 'right ';
      const ligne = rang[offre.typePrestation]++ % 3;
      positions.set(offre.id, colonne + (ligne * 50) + '%');
    }
    return positions;
  });
}
