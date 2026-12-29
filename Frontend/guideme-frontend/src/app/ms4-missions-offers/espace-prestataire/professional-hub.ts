import { PortraitProfessionnel } from './portrait-professionnel';
import { Component, ElementRef, computed, effect, inject, input, output, signal, viewChild } from '@angular/core';
import { disponibilites, MissionFiltre, couvre } from './disponibilites';
import { FormsModule } from '@angular/forms';
import type { Map as Globe, Marker } from 'maplibre-gl';
import { ApiMs4, OffreMs4, ProfilHub } from '../api-ms4';

type Point = [number, number];
const monde: Point = [-10, 6];
const centre: Point = [9.5, 34];
export const initial = { recherche: '', ville: '', type: '', langue: '', date: '', min: null as number|null, max: null as number|null };
export const cle = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
const langues = (p: ProfilHub) => (p.langues || '').split(/[,;/|]+/).map(s => s.trim()).filter(Boolean);
const uniques = (valeurs: string[]) => [...new Set(valeurs)].sort((a,b) => a.localeCompare(b,'fr'));

export function filtrer(profils: ProfilHub[], offres: OffreMs4[], f: typeof initial) {
  const index = new Map<number, OffreMs4[]>();
  for (const o of offres) {
    if (o.statut !== 'PUBLIEE') continue;
    const liste = index.get(o.prestataireId) ?? [];
    liste.push(o);
    index.set(o.prestataireId, liste);
  }
  return profils.flatMap(p => {
    if (p.disponibilite !== 'DISPONIBLE' || (f.type && p.typeProfessionnel !== f.type)) return [];
    const toutes = (index.get(p.idUtilisateur) ?? []).filter(o => o.typePrestation === p.typeProfessionnel);
    const nom = [p.prenom,p.nom].join(' ');
    const recherche = f.recherche.trim().split(/\s+/).map(cle);
    const correspond = (ville: string) => recherche.every(t => cle(nom + ville).includes(t));
    const liste = toutes.filter(o => (!f.ville || cle(f.ville) === cle(o.localisation))
      && correspond(o.localisation)
      && (!f.langue || langues(p).includes(f.langue) || o.langue === f.langue)
      && (f.min == null || o.tarifPropose >= f.min) && (f.max == null || o.tarifPropose <= f.max)
      && (!f.date || (o.disponibleDu <= f.date && o.disponibleAu >= f.date)));
    if (!liste.length && (toutes.length || f.date || f.ville || f.min != null || f.max != null ||
        !correspond('') || (f.langue && !langues(p).includes(f.langue)))) return [];

    return [{ p, nom, liste, disponible: p.disponibilite === 'DISPONIBLE' }];
  });
}

@Component({
  selector: 'app-professional-hub',
  imports: [PortraitProfessionnel, FormsModule],
  templateUrl: './professional-hub.html',
  styleUrl: './professional-hub.scss',
})
export class ProfessionalHub {
  private readonly api = inject(ApiMs4);
  readonly offres = input.required<OffreMs4[]>();
  readonly chargement = input.required<boolean>();
  readonly message = input.required<string>();
  readonly ouvrir = output<OffreMs4>();
  readonly recharger = output<void>();
  readonly conteneur = viewChild.required<ElementRef<HTMLElement>>('globe');
  readonly profils = signal(new Map<number, ProfilHub>());
  readonly attente = signal(true);
  readonly erreur = signal(false);
  readonly problemeCarte = signal('');
  readonly filtre = signal({...initial});
  readonly publiees = computed(() => this.offres().filter(o => o.statut === 'PUBLIEE' &&
    this.profils().get(o.prestataireId)?.typeProfessionnel === o.typePrestation));
  readonly villes = computed(() => uniques(this.publiees().map(o => o.localisation)));
  readonly langues = computed(() => uniques([...Array.from(this.profils().values()).flatMap(langues), ...this.publiees().map(o => o.langue)]));
  readonly missions = input.required<MissionFiltre[]>();
  readonly choix = signal<number|null>(null);
  readonly mission = computed(() => this.missions().find(m => m.id === this.choix()));
  readonly planning = disponibilites(() => {
    const date = this.filtre().date;
    return this.mission() ?? (date ? {debut:date,fin:date} : undefined);
  });
  readonly resultats = computed(() => {
    const mission = this.mission();
    const offres = this.publiees().filter(o => !mission || couvre(o,mission));
    const indisponibles = new Set(this.publiees().filter(o => o.vehicule?.disponible === false).map(o => o.prestataireId));
    const profils = [...this.profils().values()].filter(p => !indisponibles.has(p.idUtilisateur) && this.planning.libre(p.idUtilisateur));
    return filtrer(profils, offres, this.filtre()).filter(r => !mission || r.liste.length);
  });
  choisirMission(id:number|null) {
    this.choix.set(id);
    this.filtre.set({...initial});
    this.choisir(this.mission()?.lieu ?? '');
  }
  private readonly zones = signal<Record<string,Point>>({});
  private readonly carte = signal<Globe|null>(null);
  private readonly vueMonde = signal(true);
  private zoomMonde() {
    const el = this.conteneur().nativeElement;
    // Rayon apparent de la sphère en perspective, avec une marge pour le halo.
    const rayon = Math.min(el.clientWidth, el.clientHeight) * 0.43;
    const ratio = rayon / (1.5 * el.clientHeight);
    return Math.log2(Math.max(1, rayon * (Math.sqrt(1 + ratio ** 2) + ratio) * 2 * Math.PI / 512));
  }
  private lib?: typeof import('maplibre-gl');
  private detruit = false;
  private readonly requete = new AbortController();

  constructor() {
    this.charger();
    effect(onCleanup => {
      const carte = this.carte();
      const lib = this.lib;
      if (!carte || !lib) return;
      const regrouper = this.vueMonde() && !this.filtre().ville;
      const groupes = new Map<string, Map<number, {p: ProfilHub, disponible: boolean}>>();
      for (const ligne of this.resultats()) {
        for (const offre of ligne.liste) {
          if (!this.point(offre.localisation)) continue;
          const lieu = regrouper ? '' : offre.localisation;
          const groupe = groupes.get(lieu) ?? new Map<number, typeof ligne>();
          groupe.set(ligne.p.idUtilisateur, ligne);
          groupes.set(lieu, groupe);
        }
      }
      const marqueurs: Marker[] = [];
      for (const [ville, groupe] of groupes) {
        const point = regrouper ? centre : this.point(ville);
        if (!point) continue;
        const personnes = [...groupe.values()];
        const bouton = document.createElement('button');
        const types = new Set(personnes.map(x => x.p.typeProfessionnel));
        bouton.className = 'repere ' + (types.size > 1 ? 'mixte' : personnes[0].p.typeProfessionnel);
        bouton.classList.toggle('actif', personnes.some(x => x.disponible));
        bouton.textContent = groupe.size > 1 ? String(groupe.size) : '';
        bouton.title = (ville || 'Tunisie') + ' · ' + groupe.size + ' profil(s)';
        bouton.setAttribute('aria-label', bouton.title);
        bouton.onclick = () => this.choisir(ville);
        marqueurs.push(new lib.Marker({element: bouton, anchor: 'bottom'}).setLngLat(point).addTo(carte));
      }
      onCleanup(() => marqueurs.forEach(m => m.remove()));
    });
  }

  async charger() {
    this.attente.set(true);
    this.erreur.set(false);
    try {
      const liste = await this.api.annuaire();
      this.profils.set(new Map(liste.map(p => [p.idUtilisateur, p])));
    } catch { this.erreur.set(true); }
    finally { this.attente.set(false); }
  }

  async ngAfterViewInit() {
    try {
      const [module, zones] = await Promise.all([import('maplibre-gl'),
        fetch('/zones-tn.json', {signal:this.requete.signal}).then(r => r.json())]);
      if (this.detruit) return;
      this.zones.set(zones);
      // Le bundle de production expose MapLibre UMD sous l’export par défaut.
      const lib = module.default ?? module;
      this.lib = lib;
      const carte = new lib.Map({container: this.conteneur().nativeElement, center: monde,
        zoom: this.zoomMonde(), style: 'https://tiles.openfreemap.org/styles/liberty', maxZoom: 16});
      this.carte.set(carte);
      carte.addControl(new lib.NavigationControl(), 'top-right');
      carte.on('style.load', () => {
        carte.setProjection({type:'globe'});
        if (carte.getLayer('water')) carte.setPaintProperty('water','fill-color','#69ccfa');
        if (carte.getLayer('background')) carte.setPaintProperty('background','background-color','#e0f2cf');
        if (carte.getLayer('natural_earth')) carte.setPaintProperty('natural_earth','raster-opacity',
          ['interpolate',['linear'],['zoom'],0,0.85,3,0.68,7,0.1]);
      });
      carte.on('zoom', () => this.vueMonde.set(carte.getZoom() < 4.5));
      carte.on('error', () => this.problemeCarte.set('Fond de carte incomplet. Vérifiez la connexion.'));

    } catch { this.problemeCarte.set('Globe indisponible. Vérifiez WebGL et votre connexion.'); }
  }

  point(ville: string) { return Object.hasOwn(this.zones(), cle(ville)) ? this.zones()[cle(ville)] : undefined; }
  modifier(patch: Partial<typeof initial>) { this.filtre.update(f => ({...f,...patch})); }
  choisir(ville: string) {
    this.modifier({ville});
    const point = this.point(ville);
    this.carte()?.flyTo({center: point ?? centre, zoom: point ? 10 : 5.3, duration: 1600});
  }
  reset() {
    this.choix.set(null);
    this.filtre.set({...initial});
    this.carte()?.flyTo({center: monde, zoom: this.zoomMonde(), bearing: 0, pitch: 0});
  }
  ngOnDestroy() {
    this.detruit = true;
    this.requete.abort();
    this.carte()?.remove();
  }
}
