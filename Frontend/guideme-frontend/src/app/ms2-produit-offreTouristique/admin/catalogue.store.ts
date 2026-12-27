import { avecZones, zonesArrets } from '../carte/zones';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { Session } from '../../ms1-users/session';
import { nomProprietaire } from './catalogue.context';
import { MS2_URL } from '../api';
import { CategorieProduit, EtapeCircuit, OffreProduit, Produit } from './catalogue.model';

/** Réponses de MS2 : les champs vides valent null et une offre contient ses produits. */
export type ProduitApi = Produit & { proprietaireId?: number };
export type OffreApi = Omit<OffreProduit, 'produitIds'> & { proprietaireId?: number; produits: ProduitApi[] };

/** Catalogue relié au microservice MS2 (/api/produits, /api/offresTouristiques). */
@Injectable({ providedIn: 'root' })
export class CatalogueStore {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);

  readonly produits = signal<Produit[]>([]);
  readonly offres = signal<OffreProduit[]>([]);
  /** Renseigné quand le dernier chargement a échoué. */
  readonly erreur = signal<string | null>(null);

  readonly activites = computed(() => this.produits().filter((p) => p.categorie === 'ACTIVITE'));
  readonly circuits = computed(() => this.produits().filter((p) => p.categorie === 'CIRCUIT'));
  readonly produitsPublies = computed(() => this.produits().filter((p) => p.statut === 'PUBLIEE'));
  readonly enAttente = computed(
    () => this.produits().filter((p) => p.statut === 'EN_ATTENTE').length + this.offres().filter((o) => o.statut === 'EN_ATTENTE').length,
  );

  /** Message de confirmation affiché en bas à droite. */
  readonly toast = signal<{ texte: string; type: 'ok' | 'error' } | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;

  notifier(texte: string, type: 'ok' | 'error' = 'ok') {
    clearTimeout(this.toastTimer);
    this.toast.set({ texte, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 3500);
  }

  /** Exécute une action métier et affiche le succès ou l'erreur. */
  async essayer(action: () => Promise<unknown>, succes: string): Promise<boolean> {
    try {
      await action();
      this.notifier(succes);
      return true;
    } catch (e) {
      this.notifier(message(e), 'error');
      return false;
    }
  }

  /** Charge ce que l'utilisateur courant a le droit de voir. */
  async charger(): Promise<void> {
    const role = this.session.utilisateur()?.role;
    try {
      if (role === 'ADMIN') {
        const [p, o] = await Promise.all([this.get<ProduitApi[]>('/produits/gestion'), this.get<OffreApi[]>('/offresTouristiques/gestion')]);
        this.remplacer(p, o);
      } else if (role === 'PRESTATAIRE') {
        // Les publications de tous, plus tous mes éléments quel que soit leur statut.
        const [p, o, mesP, mesO] = await Promise.all([
          this.get<ProduitApi[]>('/produits'), this.get<OffreApi[]>('/offresTouristiques'),
          this.get<ProduitApi[]>('/produits/mes-publications'), this.get<OffreApi[]>('/offresTouristiques/mes-publications'),
        ]);
        this.remplacer(fusionner(p, mesP, (x) => x.idProduit), fusionner(o, mesO, (x) => x.idOffre));
      } else {
        const [p, o] = await Promise.all([this.get<ProduitApi[]>('/produits'), this.get<OffreApi[]>('/offresTouristiques')]);
        this.remplacer(p, o);
      }
      this.erreur.set(null);
    } catch (e) {
      this.remplacer([], []);
      this.erreur.set(message(e));
      this.notifier(message(e), 'error');
    }
  }

  // ---------- Produits ----------

  produit(id: number) {
    return this.produits().find((p) => p.idProduit === id);
  }

  nouveauProduit(categorie: CategorieProduit, proprietaire: string): Produit {
    const now = new Date().toISOString();
    return {
      idProduit: 0, titre: '', description: '', categorie, destination: '', adresse: '', pointRendezVous: '', sousCategorie: '',
      dureeMinutes: categorie === 'ACTIVITE' ? 120 : null, dureeJours: categorie === 'CIRCUIT' ? 3 : null,
      prixAdulte: null, prixEnfant: null, capaciteMin: 1, capaciteMax: 20, ageMinimum: null,
      langues: 'Français', accessiblePMR: false, niveauDifficulte: 'Facile', transport: '',
      inclus: '', nonInclus: '', conditions: '', equipement: '', imagePrincipale: '',
      statut: 'BROUILLON', prestataire: proprietaire, createdAt: now, updatedAt: now, etapes: [],
      afficherItineraire: true, titresJours: [], arrets: [], zone: [],
    };
  }

  /** Crée ou modifie, puis soumet si demandé. Retourne l'id enregistré. */
  async enregistrerProduit(p: Produit, soumettre: boolean): Promise<number> {
    validerProduit(p, soumettre || this.produit(p.idProduit)?.statut === 'PUBLIEE');
    const corps = corpsProduit(p);
    if (p.idProduit) {
      await this.modifierProduit(p, corps);
    } else {
      // L'id est gardé tout de suite : si la soumission échoue, un second essai modifie au lieu de recréer.
      p.idProduit = (await this.envoyer<ProduitApi>('post', '/produits', corps)).idProduit;
    }
    try {
      if (soumettre) await this.envoyer('post', `/produits/${p.idProduit}/soumettre`);
    } finally {
      await this.charger();
    }
    return p.idProduit;
  }

  /**
   * Modification d'un produit existant : les champs partent dans `PUT /produits/{id}` et, pour un circuit,
   * les étapes sont synchronisées une à une (ajout, modification, déplacement, suppression).
   */
  private async modifierProduit(p: Produit, corps: ReturnType<typeof corpsProduit>) {
    // Publié : un seul envoi, pour que le produit reste complet à tout instant.
    if (this.produit(p.idProduit)?.statut === 'PUBLIEE') {
      await this.envoyer('put', `/produits/${p.idProduit}/complet`, corps);
      return;
    }
    const { etapes: _, ...champs } = corps;
    if (p.categorie !== 'CIRCUIT') {
      await this.envoyer('put', `/produits/${p.idProduit}`, champs);
      return;
    }
    const ancien = this.produit(p.idProduit);
    // Si la durée diminue, les étapes en trop doivent disparaître avant la modification des champs.
    const dureeBaisse = (p.dureeJours ?? 0) < (ancien?.dureeJours ?? 0);
    if (!dureeBaisse) await this.envoyer('put', `/produits/${p.idProduit}`, champs);
    await this.synchroniserEtapes(p.idProduit, ancien?.etapes ?? [], p.etapes);
    if (dureeBaisse) await this.envoyer('put', `/produits/${p.idProduit}`, champs);
  }

  // ---------- Étapes d'un circuit (routes dédiées de MS2) ----------

  ajouterEtape(idProduit: number, e: EtapeCircuit) {
    return this.envoyer<EtapeCircuit>('post', `/produits/${idProduit}/etapes`, corpsEtape(e));
  }
  modifierEtape(e: EtapeCircuit) {
    return this.envoyer<EtapeCircuit>('put', `/etapes/${e.idEtape}`, corpsEtape(e));
  }
  /** Change seulement la position (jour et rang) d'une étape. */
  deplacerEtape(idEtape: number, numeroJour: number, ordre: number) {
    return this.envoyer<EtapeCircuit>('patch', `/etapes/${idEtape}/ordre?numeroJour=${numeroJour}&ordre=${ordre}`);
  }
  supprimerEtape(idEtape: number) {
    return this.envoyer('delete', `/etapes/${idEtape}`);
  }

  /** Applique la différence entre les étapes enregistrées (`avant`) et celles du formulaire (`apres`). */
  private async synchroniserEtapes(idProduit: number, avant: EtapeCircuit[], apres: EtapeCircuit[]) {
    const connues = new Map(avant.map((e) => [e.idEtape, e]));
    const gardees = new Set(apres.map((e) => e.idEtape).filter((id) => id != null && connues.has(id)));
    const existantes = apres.filter((e) => e.idEtape != null && connues.has(e.idEtape));
    const nouvelles = apres.filter((e) => e.idEtape == null || !connues.has(e.idEtape));
    const deplacees = existantes.filter((e) => {
      const a = connues.get(e.idEtape)!;
      return a.numeroJour !== e.numeroJour || a.ordre !== e.ordre;
    });
    const contenuModifie = (e: EtapeCircuit) => {
      const { numeroJour: _j, ordre: _o, ...nouveau } = corpsEtape(e);
      const { numeroJour: _j2, ordre: _o2, ...ancien } = corpsEtape(connues.get(e.idEtape)!);
      return JSON.stringify(nouveau) !== JSON.stringify(ancien);
    };

    for (const e of avant) if (!gardees.has(e.idEtape)) await this.supprimerEtape(e.idEtape!);

    // Plusieurs étapes qui changent de place peuvent se gêner (échange, décalage) : on les parque d'abord sur un rang libre.
    if (deplacees.length > 1) {
      let i = 0;
      for (const e of deplacees) await this.deplacerEtape(e.idEtape!, connues.get(e.idEtape)!.numeroJour, 1000 + i++);
    }
    for (const e of deplacees) {
      if (contenuModifie(e)) await this.modifierEtape(e);
      else await this.deplacerEtape(e.idEtape!, e.numeroJour, e.ordre);
    }
    for (const e of existantes) if (!deplacees.includes(e) && contenuModifie(e)) await this.modifierEtape(e);
    for (const e of nouvelles) await this.ajouterEtape(idProduit, e);
  }

  /** Place le produit dans le calendrier (null : l'en retire) sans changer son statut. */
  fixerDate(id: number, date: string | null) {
    return this.action('patch', `/produits/${id}/date${date ? `?date=${date}` : ''}`);
  }
  soumettreProduit(id: number) { return this.action('post', `/produits/${id}/soumettre`); }
  accepterProduit(id: number) { return this.action('post', `/produits/${id}/accepter`); }
  refuserProduit(id: number, motif: string) { return this.action('post', `/produits/${id}/refuser?motif=${encodeURIComponent(motif)}`); }
  publierProduit(id: number) { return this.action('post', `/produits/${id}/publier`); }
  archiverProduit(id: number) { return this.action('patch', `/produits/${id}/archiver`); }
  /** Suppression définitive : brouillon, refusé ou archivé, et non inclus dans une offre. */
  supprimerProduit(id: number) { return this.action('delete', `/produits/${id}`); }

  /** La copie repart en brouillon. */
  async dupliquerProduit(id: number): Promise<number> {
    const copie = await this.envoyer<ProduitApi>('post', `/produits/${id}/dupliquer`);
    await this.charger();
    return copie.idProduit;
  }

  /** Envoie une photo à MS2 et retourne son adresse. */
  async envoyerImage(fichier: File): Promise<string> {
    const corps = new FormData();
    corps.append('fichier', fichier);
    return (await this.envoyer<{ url: string }>('post', '/images', corps)).url;
  }

  // ---------- Offres ----------

  offre(id: number) {
    return this.offres().find((o) => o.idOffre === id);
  }

  nouvelleOffre(proprietaire: string): OffreProduit {
    const now = new Date().toISOString();
    return {
      idOffre: 0, titre: '', description: '', prixGlobal: null, dateDebut: '', dateFin: '',
      inclus: '', nonInclus: '', conditions: '', statut: 'BROUILLON', prestataire: proprietaire,
      createdAt: now, updatedAt: now, produitIds: [],
    };
  }

  async enregistrerOffre(o: OffreProduit, soumettre: boolean): Promise<number> {
    const corps = {
      titre: o.titre, description: o.description, prixGlobal: o.prixGlobal, dateDebut: o.dateDebut || null, dateFin: o.dateFin || null,
      inclus: o.inclus, nonInclus: o.nonInclus, conditions: o.conditions,
    };
    try {
      if (o.idOffre && o.statut === 'PUBLIEE') {
        // Offre en ligne : champs et produits changent ensemble, elle reste publiée.
        await this.envoyer('put', `/offresTouristiques/${o.idOffre}`, { ...corps, produits: o.produitIds.map((idProduit) => ({ idProduit })) });
      } else if (o.idOffre) {
        const url = `/offresTouristiques/${o.idOffre}`;
        const actuels = (await this.envoyer<OffreApi>('put', url, corps)).produits.map((p) => p.idProduit);
        for (const id of actuels.filter((x) => !o.produitIds.includes(x))) await this.envoyer('delete', `${url}/produits/${id}`);
        for (const id of o.produitIds.filter((x) => !actuels.includes(x))) await this.envoyer('post', `${url}/produits/${id}`);
      } else {
        const produits = o.produitIds.map((idProduit) => ({ idProduit }));
        o.idOffre = (await this.envoyer<OffreApi>('post', '/offresTouristiques', { ...corps, produits })).idOffre;
      }
      if (soumettre) await this.envoyer('post', `/offresTouristiques/${o.idOffre}/soumettre`);
    } finally {
      await this.charger();
    }
    return o.idOffre;
  }

  soumettreOffre(id: number) { return this.action('post', `/offresTouristiques/${id}/soumettre`); }
  accepterOffre(id: number) { return this.action('post', `/offresTouristiques/${id}/accepter`); }
  refuserOffre(id: number, motif: string) { return this.action('post', `/offresTouristiques/${id}/refuser?motif=${encodeURIComponent(motif)}`); }
  publierOffre(id: number) { return this.action('post', `/offresTouristiques/${id}/publier`); }
  archiverOffre(id: number) { return this.action('patch', `/offresTouristiques/${id}/archiver`); }
  /** Suppression définitive : brouillon, refusée ou archivée (les produits inclus sont conservés). */
  supprimerOffre(id: number) { return this.action('delete', `/offresTouristiques/${id}`); }

  async dupliquerOffre(id: number): Promise<number> {
    const copie = await this.envoyer<OffreApi>('post', `/offresTouristiques/${id}/dupliquer`);
    await this.charger();
    return copie.idOffre;
  }

  // ---------- Interne ----------

  private get<T>(chemin: string) {
    return firstValueFrom(this.http.get<T>(MS2_URL + chemin));
  }

  private envoyer<T>(methode: 'post' | 'put' | 'patch' | 'delete', chemin: string, body?: unknown) {
    return firstValueFrom(this.http.request<T>(methode, MS2_URL + chemin, { body }));
  }

  private async action(methode: 'post' | 'patch' | 'delete', chemin: string) {
    await this.envoyer(methode, chemin);
    await this.charger();
  }

  private remplacer(produits: ProduitApi[], offres: OffreApi[]) {
    this.produits.set(produits.map(versProduit).sort((a, b) => b.idProduit - a.idProduit));
    this.offres.set(offres.map(versOffre).sort((a, b) => b.idOffre - a.idOffre));
  }
}

// ---------- Conversion MS2 <-> front ----------

const sansNull = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null)) as Partial<T>;

const nomDe = nomProprietaire;

const fusionner = <T>(publics: T[], miens: T[], id: (x: T) => number) => [...new Map([...publics, ...miens].map((x) => [id(x), x])).values()];

/** Les photos envoyées sont servies par la passerelle, quelle que soit l'adresse enregistrée. */
const adresseImage = (url: string | null | undefined) =>
  (url ?? '').replace(/^https?:\/\/[^/]+(?=\/images\/)/, MS2_URL.replace(/\/api$/, ''));

export function versProduit(p: ProduitApi): Produit {
  const vide = {
    titre: '', description: '', destination: '', sousCategorie: '', adresse: '', pointRendezVous: '', lieuDepart: '', lieuArrivee: '',
    transport: '', niveauDifficulte: '', langues: '', inclus: '', nonInclus: '', conditions: '', equipement: '', imagePrincipale: '',
    dureeMinutes: null, dureeJours: null, distanceKm: null, prixAdulte: null, prixEnfant: null,
    capaciteMin: null, capaciteMax: null, ageMinimum: null, accessiblePMR: false,
    afficherItineraire: true, titresJours: [], arrets: [], zone: [], heureDepart: '', minutesAvance: null, descriptionDepart: '', photoDepart: '',
  };
  return {
    ...vide, ...(sansNull(p) as Produit), prestataire: nomDe(p.proprietaireId), imagePrincipale: adresseImage(p.imagePrincipale),
    photoDepart: adresseImage(p.photoDepart), heureDepart: p.heureDepart?.slice(0, 5) ?? '',
    arrets: avecZones((p.arrets ?? []).map((a) => ({ ...a, heure: a.heure?.slice(0, 5) ?? '' })), p.modePriseEnCharge === 'ARRETS' ? (p.zone ?? []) : []),
    zone: p.modePriseEnCharge === 'ZONE' ? (p.zone ?? []) : [],
    etapes: p.etapes.map((e) => ({ ...(sansNull(e) as EtapeCircuit), heureDebut: e.heureDebut?.slice(0, 5) ?? '', heureFin: e.heureFin?.slice(0, 5) ?? '', imageUrl: adresseImage(e.imageUrl) })),
  };
}

export function versOffre(o: OffreApi): OffreProduit {
  const { produits, ...reste } = o;
  const vide = { titre: '', description: '', prixGlobal: null, dateDebut: '', dateFin: '', inclus: '', nonInclus: '', conditions: '' };
  return { ...vide, ...(sansNull(reste) as OffreProduit), prestataire: nomDe(o.proprietaireId), produitIds: produits.map((p) => p.idProduit) };
}

/** Champs modifiables seulement : MS2 gère l'identité, le statut et les dates. */
function corpsProduit(p: Produit) {
  const { idProduit, statut, proprietaireId, prestataire, motifRefus, createdAt, updatedAt, etapes, ...champs } = p as Produit & Record<string, unknown>;
  delete (champs as Record<string, unknown>)['createdBy'];
  delete (champs as Record<string, unknown>)['validatedBy'];
  return {
    ...champs,
    datePrevue: p.datePrevue || null,
    heureDepart: p.heureDepart || null,
    arrets: p.arrets.map((a) => ({ nom: a.nom.trim(), heure: a.heure || null, latitude: a.latitude ?? null, longitude: a.longitude ?? null })),
    zone: p.modePriseEnCharge === 'ARRETS' ? zonesArrets(p.arrets) : p.zone,
    etapes: trierEtapes(etapes).map(corpsEtape),
  };
}

/** Corps d'une étape pour les routes /produits/{id}/etapes et /etapes/{id}. */
function corpsEtape(e: EtapeCircuit) {
  return {
    numeroJour: e.numeroJour, ordre: e.ordre, lieu: e.lieu.trim(), heureDebut: e.heureDebut || null, heureFin: e.heureFin || null,
    distanceKm: e.distanceKm ?? null, description: e.description || null,
    latitude: e.latitude ?? null, longitude: e.longitude ?? null,
    titre: e.titre?.trim() || null, type: e.type ?? null, dureeMinutes: e.dureeMinutes || null,
    tempsFort: !!e.tempsFort, optionnelle: !!e.optionnelle, imageUrl: e.imageUrl || null,
  };
}

/** Message lisible à partir d'une erreur HTTP (MS2 répond avec un « detail »). */
export function message(e: unknown): string {
  if (!(e instanceof HttpErrorResponse)) return (e as Error).message;
  if (e.status === 0) return 'Le service MS2 est injoignable : vérifiez qu’il est démarré (port 8082).';
  if (e.status === 401) return 'Connexion requise : MS2 n’a pas reçu d’utilisateur authentifié.';
  return e.error?.detail ?? `Erreur MS2 (${e.status}).`;
}

// ---------- Règles métier (copie de ValidationMetier.java) ----------

function exiger(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function texte(v: string | undefined, champ: string) {
  exiger(!!v && !!v.trim(), `${champ} est obligatoire.`);
}

function prix(v: number | null | undefined) {
  exiger(v == null || (v >= 0 && Math.round(v * 100) === v * 100), 'Le prix doit être positif ou nul, avec au plus deux décimales.');
}

function positif(v: number | null | undefined, champ: string) {
  exiger(v == null || v > 0, `${champ} doit être positif.`);
}

function distance(v: number | null | undefined) {
  exiger(v == null || (Number.isFinite(v) && v >= 0), 'Distance invalide.');
}

export function validerProduit(p: Produit, publication: boolean) {
  exiger(!!p.categorie, 'Catégorie obligatoire.');
  prix(p.prixAdulte);
  prix(p.prixEnfant);
  positif(p.dureeMinutes, 'La durée en minutes');
  positif(p.dureeJours, 'La durée en jours');
  positif(p.capaciteMin, 'La capacité minimale');
  positif(p.capaciteMax, 'La capacité maximale');
  exiger(p.capaciteMin == null || p.capaciteMax == null || p.capaciteMin <= p.capaciteMax, 'Capacités incohérentes : le minimum dépasse le maximum.');
  exiger(p.ageMinimum == null || p.ageMinimum >= 0, 'Âge minimum invalide.');
  distance(p.distanceKm);
  depart(p, publication);
  if (publication) {
    texte(p.titre, 'Le titre');
    texte(p.description, 'La description');
    texte(p.destination, 'La destination');
    exiger(p.prixAdulte != null && p.capaciteMax != null, 'Le prix adulte et la capacité maximale sont obligatoires.');
    if (p.categorie === 'CIRCUIT') {
      exiger(p.dureeJours != null && p.etapes.length > 0, 'Un circuit doit avoir une durée en jours et au moins une étape.');
    } else {
      exiger(p.dureeMinutes != null, 'La durée en minutes est obligatoire.');
    }
  }
  const positions = new Set<string>();
  for (const e of p.etapes) {
    etape(e, p);
    const cle = `${e.numeroJour}:${e.ordre}`;
    exiger(!positions.has(cle), `Deux étapes occupent la même position (jour ${e.numeroJour}, ordre ${e.ordre}).`);
    positions.add(cle);
  }
}

/** Mêmes règles que MS2 (ValidationMetier.depart). */
function depart(p: Produit, publication: boolean) {
  exiger(p.minutesAvance == null || (p.minutesAvance >= 0 && p.minutesAvance <= 1440), 'Avance au départ invalide.');
  let precedente = '';
  for (const a of p.arrets) {
    texte(a.nom, 'Le lieu de chaque arrêt');
    if (!a.heure) continue;
    exiger(a.heure > precedente, `L’arrêt « ${a.nom} » doit suivre l’ordre des heures de passage.`);
    precedente = a.heure;
  }
  if (!publication || p.typeDepart !== 'PRISE_EN_CHARGE') return;
  exiger(!!p.modePriseEnCharge, 'Choisissez des arrêts ou une zone de prise en charge.');
  if (p.modePriseEnCharge === 'ARRETS') exiger(p.arrets.length > 0 && p.arrets.every((a) => !!a.heure), 'Ajoutez au moins un arrêt, chacun avec son heure de passage.');
  else exiger(p.zone.some((z) => !z.exclusion), 'Dessinez au moins une zone de prise en charge.');
}

function etape(e: EtapeCircuit, p: Produit) {
  exiger(p.categorie === 'CIRCUIT', 'Seul un circuit peut avoir des étapes.');
  exiger(e.numeroJour > 0, 'Numéro de jour invalide.');
  exiger(e.ordre > 0, 'Ordre invalide.');
  exiger(p.dureeJours == null || e.numeroJour <= p.dureeJours, `L’étape « ${e.lieu || '?'} » dépasse la durée du circuit.`);
  texte(e.lieu, 'Le lieu de chaque étape');
  distance(e.distanceKm);
  exiger(!e.heureDebut || !e.heureFin || e.heureFin > e.heureDebut, `Horaires incohérents pour l’étape « ${e.lieu} ».`);
}

export function trierEtapes(etapes: EtapeCircuit[]) {
  return [...etapes].sort((a, b) => a.numeroJour - b.numeroJour || a.ordre - b.ordre);
}
