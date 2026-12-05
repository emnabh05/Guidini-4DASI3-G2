import { Injectable, computed, signal } from '@angular/core';
import { CategorieProduit, EtapeCircuit, OffreProduit, Produit, StatutPublication } from './catalogue.model';
import { OFFRES_DEMO, PRODUITS_DEMO } from './catalogue.demo';
import { ADMIN_PROPRIETAIRE } from './catalogue.context';

/**
 * Catalogue côté front (données de démonstration enregistrées dans le navigateur).
 * Les méthodes reprennent les endpoints de MS2 (/api/produits, /api/offres) et les
 * règles de ValidationMetier.java : il suffira de remplacer le stockage local par
 * des appels HttpClient quand l'authentification MS1 sera branchée.
 */
@Injectable({ providedIn: 'root' })
export class CatalogueStore {
  private static readonly KEY = 'guidini.ms2.catalogue.v2';

  readonly produits = signal<Produit[]>([]);
  readonly offres = signal<OffreProduit[]>([]);

  readonly activites = computed(() => this.produits().filter((p) => p.categorie === 'ACTIVITE'));
  readonly circuits = computed(() => this.produits().filter((p) => p.categorie === 'CIRCUIT'));
  readonly produitsPublies = computed(() => this.produits().filter((p) => p.statut === 'PUBLIEE'));
  readonly enAttente = computed(
    () => this.produits().filter((p) => p.statut === 'EN_ATTENTE').length + this.offres().filter((o) => o.statut === 'EN_ATTENTE').length,
  );

  /** Message de confirmation affiché en bas à droite. */
  readonly toast = signal<{ texte: string; type: 'ok' | 'error' } | null>(null);
  private toastTimer?: ReturnType<typeof setTimeout>;

  constructor() {
    this.charger();
  }

  notifier(texte: string, type: 'ok' | 'error' = 'ok') {
    clearTimeout(this.toastTimer);
    this.toast.set({ texte, type });
    this.toastTimer = setTimeout(() => this.toast.set(null), 3500);
  }

  /** Exécute une action métier et affiche le succès ou l'erreur. */
  essayer(action: () => void, succes: string): boolean {
    try {
      action();
      this.notifier(succes);
      return true;
    } catch (e) {
      this.notifier((e as Error).message, 'error');
      return false;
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
    };
  }

  /** POST /api/produits (id = 0) ou PUT /api/produits/{id}. Retourne l'id enregistré. */
  enregistrerProduit(p: Produit, soumettre: boolean): number {
    if (p.idProduit) {
      const actuel = this.produit(p.idProduit);
      if (actuel) this.modifiable(actuel.statut);
    }
    validerProduit(p, soumettre);
    const now = new Date().toISOString();
    const copie: Produit = structuredClone({ ...p, updatedAt: now, statut: soumettre ? 'EN_ATTENTE' : p.idProduit ? p.statut : 'BROUILLON' });
    copie.etapes = trierEtapes(copie.etapes);
    if (soumettre) copie.motifRefus = undefined;
    if (!copie.idProduit) {
      copie.idProduit = this.prochainId(this.produits().map((x) => x.idProduit));
      copie.createdAt = now;
      this.produits.update((l) => [copie, ...l]);
    } else {
      this.produits.update((l) => l.map((x) => (x.idProduit === copie.idProduit ? copie : x)));
    }
    this.sauver();
    return copie.idProduit;
  }

  /** POST /api/produits/{id}/soumettre */
  soumettreProduit(id: number) {
    const p = this.exiger(this.produit(id));
    this.modifiable(p.statut);
    validerProduit(p, true);
    this.statutProduit(id, 'EN_ATTENTE');
  }

  /** POST /api/produits/{id}/accepter */
  accepterProduit(id: number) {
    enAttente(this.exiger(this.produit(id)).statut);
    this.statutProduit(id, 'PUBLIEE');
  }

  /** POST /api/produits/{id}/refuser?motif= */
  refuserProduit(id: number, motif: string) {
    enAttente(this.exiger(this.produit(id)).statut);
    exiger(!!motif?.trim(), 'Le motif du refus est obligatoire.');
    this.statutProduit(id, 'REFUSEE', motif.trim());
  }

  /** POST /api/produits/{id}/publier : réservé aux produits créés par l'administration (règle MS2). */
  publierProduit(id: number) {
    const p = this.exiger(this.produit(id));
    exiger(p.prestataire === ADMIN_PROPRIETAIRE, 'Publication directe réservée aux produits de l’administration : ce produit doit passer par la validation.');
    exiger(p.statut === 'BROUILLON' || p.statut === 'REFUSEE', 'Seul un brouillon peut être publié directement.');
    validerProduit(p, true);
    this.statutProduit(id, 'PUBLIEE');
  }

  /** PATCH /api/produits/{id}/archiver (MS2 n'a pas de suppression : on archive). */
  archiverProduit(id: number) {
    exiger(this.exiger(this.produit(id)).statut !== 'ARCHIVEE', 'Ce produit est déjà archivé.');
    this.statutProduit(id, 'ARCHIVEE');
  }

  /** POST /api/produits/{id}/dupliquer : la copie repart en brouillon. */
  dupliquerProduit(id: number): number {
    const src = this.exiger(this.produit(id));
    const now = new Date().toISOString();
    const copie: Produit = {
      ...structuredClone(src), idProduit: this.prochainId(this.produits().map((x) => x.idProduit)),
      titre: `${src.titre} (copie)`, statut: 'BROUILLON', motifRefus: undefined, createdAt: now, updatedAt: now,
    };
    this.produits.update((l) => [copie, ...l]);
    this.sauver();
    return copie.idProduit;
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

  enregistrerOffre(o: OffreProduit, soumettre: boolean): number {
    if (o.idOffre) {
      const actuel = this.offre(o.idOffre);
      if (actuel) this.modifiable(actuel.statut);
    }
    this.validerOffre(o, soumettre);
    const now = new Date().toISOString();
    const copie: OffreProduit = structuredClone({ ...o, updatedAt: now, statut: soumettre ? 'EN_ATTENTE' : o.idOffre ? o.statut : 'BROUILLON' });
    if (!copie.idOffre) {
      copie.idOffre = this.prochainId(this.offres().map((x) => x.idOffre));
      copie.createdAt = now;
      this.offres.update((l) => [copie, ...l]);
    } else {
      this.offres.update((l) => l.map((x) => (x.idOffre === copie.idOffre ? copie : x)));
    }
    this.sauver();
    return copie.idOffre;
  }

  accepterOffre(id: number) {
    enAttente(this.exiger(this.offre(id)).statut);
    this.statutOffre(id, 'PUBLIEE');
  }

  refuserOffre(id: number, motif: string) {
    enAttente(this.exiger(this.offre(id)).statut);
    exiger(!!motif?.trim(), 'Le motif du refus est obligatoire.');
    this.statutOffre(id, 'REFUSEE', motif.trim());
  }

  publierOffre(id: number) {
    const o = this.exiger(this.offre(id));
    exiger(o.prestataire === ADMIN_PROPRIETAIRE, 'Publication directe réservée aux offres de l’administration : cette offre doit passer par la validation.');
    exiger(o.statut === 'BROUILLON' || o.statut === 'REFUSEE', 'Seul un brouillon peut être publié directement.');
    this.validerOffre(o, true);
    this.statutOffre(id, 'PUBLIEE');
  }

  archiverOffre(id: number) {
    exiger(this.exiger(this.offre(id)).statut !== 'ARCHIVEE', 'Cette offre est déjà archivée.');
    this.statutOffre(id, 'ARCHIVEE');
  }

  /** POST /api/offres/{id}/soumettre */
  soumettreOffre(id: number) {
    const o = this.exiger(this.offre(id));
    this.modifiable(o.statut);
    this.validerOffre(o, true);
    this.statutOffre(id, 'EN_ATTENTE');
  }

  dupliquerOffre(id: number): number {
    const src = this.exiger(this.offre(id));
    const now = new Date().toISOString();
    const copie: OffreProduit = {
      ...structuredClone(src), idOffre: this.prochainId(this.offres().map((x) => x.idOffre)),
      titre: `${src.titre} (copie)`, statut: 'BROUILLON', motifRefus: undefined, createdAt: now, updatedAt: now,
    };
    this.offres.update((l) => [copie, ...l]);
    this.sauver();
    return copie.idOffre;
  }


  /** Remet les données de démonstration. */
  reinitialiser() {
    this.produits.set(structuredClone(PRODUITS_DEMO));
    this.offres.set(structuredClone(OFFRES_DEMO));
    this.sauver();
  }

  // ---------- Interne ----------

  private validerOffre(o: OffreProduit, publication: boolean) {
    exiger(!!o, 'Offre obligatoire.');
    prix(o.prixGlobal);
    exiger(!o.dateDebut || !o.dateFin || o.dateFin >= o.dateDebut, 'Dates de validité incohérentes.');
    if (publication) {
      texte(o.titre, 'Titre');
      texte(o.description, 'Description');
      exiger(o.prixGlobal != null && !!o.dateDebut && !!o.dateFin, 'Prix global et dates obligatoires.');
      exiger(o.produitIds.length > 0, 'Une offre doit contenir au moins un produit.');
      exiger(o.produitIds.every((id) => this.produit(id)?.statut !== 'ARCHIVEE'), 'Une offre ne peut pas contenir de produit archivé.');
      exiger(
        o.produitIds.every((id) => this.produit(id)?.statut === 'PUBLIEE'),
        'Tous les produits de l’offre doivent être publiés.',
      );
    }
  }

  private modifiable(statut: StatutPublication) {
    if (statut !== 'BROUILLON' && statut !== 'REFUSEE') {
      throw new Error('Seuls les brouillons et les éléments refusés sont modifiables.');
    }
  }

  private statutProduit(id: number, statut: StatutPublication, motifRefus?: string) {
    const now = new Date().toISOString();
    this.produits.update((l) => l.map((p) => (p.idProduit === id ? { ...p, statut, motifRefus, updatedAt: now } : p)));
    this.sauver();
  }

  private statutOffre(id: number, statut: StatutPublication, motifRefus?: string) {
    const now = new Date().toISOString();
    this.offres.update((l) => l.map((o) => (o.idOffre === id ? { ...o, statut, motifRefus, updatedAt: now } : o)));
    this.sauver();
  }

  private exiger<T>(v: T | undefined): T {
    if (!v) throw new Error('Ressource introuvable.');
    return v;
  }

  private prochainId(ids: number[]) {
    return Math.max(0, ...ids) + 1;
  }

  private charger() {
    try {
      const brut = localStorage.getItem(CatalogueStore.KEY);
      if (brut) {
        const d = JSON.parse(brut);
        this.produits.set(d.produits ?? []);
        this.offres.set(d.offres ?? []);
        return;
      }
    } catch { /* stockage indisponible ou corrompu */ }
    this.reinitialiser();
  }

  private sauver() {
    try {
      localStorage.setItem(CatalogueStore.KEY, JSON.stringify({ produits: this.produits(), offres: this.offres() }));
    } catch { /* stockage indisponible */ }
  }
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

function enAttente(statut: StatutPublication) {
  exiger(statut === 'EN_ATTENTE', 'La publication doit être en attente.');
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
