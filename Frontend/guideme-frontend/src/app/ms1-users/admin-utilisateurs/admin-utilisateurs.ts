import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { DatePipe, DecimalPipe } from '@angular/common';

const API = 'http://localhost:8080/api';

interface Compte {
  idUtilisateur: number; nom: string; prenom: string; email: string | null;
  telephone: string | null; role: string; statut: string; dateCreation: string | null;
}
interface Detail { chargement: boolean; profil: any; docs: any[]; photo: string | null; reservations: any[] | null }

const ROLES: Record<string, string> = {
  TOURISTE: 'Touriste', PRESTATAIRE: 'Prestataire', GUIDE: 'Guide', CHAUFFEUR: 'Chauffeur', ADMIN: 'Administrateur',
};
const STATUTS: Record<string, string> = {
  ACTIF: 'Actif', EN_ATTENTE_VALIDATION: 'En attente', SUSPENDU: 'Suspendu', DESACTIVE: 'Refusé / désactivé',
};

@Component({
  selector: 'app-admin-utilisateurs',
    imports: [DatePipe, DecimalPipe],
  template: `
    <div class="page-head">
      <div>
        <h1>
          <svg viewBox="0 0 24 24"><path d="M9 11a4 4 0 100-8 4 4 0 000 8" /><path d="M2 21c0-8 14-8 14 0" /><path d="M17 4a4 4 0 010 7" /><path d="M18 15c3 1 4 3 4 6" /></svg>
          Utilisateurs
        </h1>
        <p>Validez les nouveaux comptes et gérez les utilisateurs de la plateforme.</p>
      </div>
    </div>

    <div class="kpis">
      @for (f of filtres; track f.valeur) {
        <button type="button" class="kpi" [class.on]="filtre() === f.valeur" [class.attente]="f.valeur === 'EN_ATTENTE_VALIDATION'"
          (click)="filtre.set(f.valeur)">
          <b>{{ compter(f.valeur) }}</b>
          <span>{{ f.label }}</span>
        </button>
      }
    </div>

    <div class="card">
      <div class="toolbar">
        <div class="search">
          <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7" /><path d="M16.5 16.5L21 21" /></svg>
          <input class="input" type="search" placeholder="Rechercher (nom, email, téléphone)"
            [value]="recherche()" (input)="recherche.set($any($event.target).value)" />
        </div>
        <div class="filter">
          <label for="role">Rôle</label>
          <select id="role" class="input" [value]="roleFiltre()" (change)="roleFiltre.set($any($event.target).value)">
            <option value="TOUS">Tous les rôles</option>
            @for (r of rolesListe; track r) { <option [value]="r">{{ libelleRole(r) }}</option> }
          </select>
        </div>
        <span class="count">{{ visibles().length }} résultat(s)</span>
      </div>

      @if (chargement()) {
        <div class="empty"><b>Chargement…</b></div>
      } @else if (!visibles().length) {
        <div class="empty">
          <svg viewBox="0 0 24 24"><path d="M9 11a4 4 0 100-8 4 4 0 000 8" /><path d="M2 21c0-8 14-8 14 0" /></svg>
          <b>Aucun utilisateur</b>
          Aucun compte ne correspond à ces filtres.
        </div>
      } @else {
        <div class="table-wrap">
          <table>
            <thead>
              <tr><th>Utilisateur</th><th>Téléphone</th><th>Rôle</th><th>Statut</th><th>Inscrit le</th><th class="r">Actions</th></tr>
            </thead>
            <tbody>
              @for (u of visibles(); track u.idUtilisateur) {
                <tr>
                  <td>
                    <div class="who">
                      <span class="av">{{ initiales(u) }}</span>
                      <div><strong>{{ u.prenom }} {{ u.nom }}</strong><small>{{ u.email }}</small></div>
                    </div>
                  </td>
                  <td class="nw">{{ u.telephone || '—' }}</td>
                  <td><span class="role">{{ libelleRole(u.role) }}</span></td>
                  <td><span class="badge" [class]="u.statut">{{ libelleStatut(u.statut) }}</span></td>
                  <td class="nw muted">{{ u.dateCreation ? (u.dateCreation | date: 'dd/MM/yyyy') : '—' }}</td>
                  <td class="r">
                    <div class="row-actions">
                      <button type="button" class="btn sm" (click)="voirDetail(u)">
                        {{ ouvert() === u.idUtilisateur ? 'Masquer' : 'Détails' }}
                      </button>
                      @if (u.role !== 'ADMIN') {
                        @if (u.statut === 'EN_ATTENTE_VALIDATION') {
                          <button type="button" class="btn sm success" (click)="changer(u, 'ACTIF')">Accepter</button>
                          <button type="button" class="btn sm danger" (click)="changer(u, 'DESACTIVE')">Refuser</button>
                        } @else if (u.statut === 'ACTIF') {
                          <button type="button" class="btn sm danger" (click)="changer(u, 'SUSPENDU')">Suspendre</button>
                        } @else {
                          <button type="button" class="btn sm success" (click)="changer(u, 'ACTIF')">Réactiver</button>
                        }
                        @if (aSupprimer() === u.idUtilisateur) {
                          <button type="button" class="btn sm danger-fill" (click)="supprimer(u)">Confirmer</button>
                          <button type="button" class="btn sm" (click)="aSupprimer.set(null)">Annuler</button>
                        } @else {
                          <button type="button" class="btn sm danger" (click)="aSupprimer.set(u.idUtilisateur)">Supprimer</button>
                        }
                      }
                    </div>
                  </td>
                </tr>
                @if (ouvert() === u.idUtilisateur) {
                  <tr class="detail">
                    <td colspan="6">
                      @if (detail(); as d) {
                        @if (d.chargement) {
                          <p class="muted">Chargement du détail…</p>
                        } @else {
                          <div class="detail-grid">
                            <div class="detail-id">
                              <span class="av grand">
                                @if (d.photo) { <img [src]="d.photo" alt="" /> } @else { {{ initiales(u) }} }
                              </span>
                              <div>
                                <strong>{{ u.prenom }} {{ u.nom }}</strong>
                                <small>{{ libelleRole(u.role) }}</small>
                              </div>
                            </div>
                            <div class="activite">
  <h3>Activité</h3>
  @if (d.reservations === null) {
    <p class="muted">Service réservations indisponible.</p>
  } @else {
    @for (r of d.reservations; track r.idReservation) {
      <p>
        <span>{{ r.dateReservation | date: 'dd/MM/yyyy' }}</span>
        {{ nettoyer(r.typeReservation) }} · {{ r.montantTotal | number: '1.2-2' }} DT · {{ nettoyer(r.statut) }}
      </p>
    } @empty {
      <p class="muted">{{ u.role === 'TOURISTE' ? 'Aucune réservation.' : 'Pas d’historique de réservation pour ce rôle.' }}</p>
    }
  }
</div>
                            <div>
                              <h3>Profil</h3>
                              @for (l of lignesProfil(u.role, d.profil); track l[0]) {
                                @if (l[1]) { <p><span>{{ l[0] }}</span>{{ l[1] }}</p> }
                              } @empty {
                                <p class="muted">Profil non renseigné.</p>
                              }
                            </div>
                            <div>
                              <h3>Documents</h3>
                              @for (doc of d.docs; track $index) {
                                <p>
                                  <span>{{ nettoyer(doc.typeDocument) }}</span>
                                  {{ doc.numeroDocument || '—' }} · {{ nettoyer(doc.statutVerification) }}
                                </p>
                              } @empty {
                                <p class="muted">{{ u.role === 'TOURISTE' || u.role === 'ADMIN' ? 'Aucun document requis.' : 'Aucun document déposé.' }}</p>
                              }
                            </div>
                          </div>
                        }
                      }
                    </td>
                  </tr>
                }
              }
            </tbody>
          </table>
        </div>
      }
    </div>

    @if (message(); as m) {
      <div class="alert toast" [class.ok]="m.ok" [class.error]="!m.ok" role="status">{{ m.texte }}</div>
    }
  `,
  styles: [`
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-bottom: 18px; }
    .kpi { text-align: left; padding: 16px 18px; border: 1px solid var(--line); border-radius: 14px; background: #fff; cursor: pointer; display: flex; flex-direction: column; gap: 2px; }
    .kpi b { font-size: 26px; font-weight: 800; }
    .kpi span { color: var(--muted); font-size: 13px; font-weight: 600; }
    .kpi:hover { border-color: #c3d0e8; }
    .kpi.on { border-color: var(--blue); background: #eaf2ff; }
    .kpi.attente b { color: #c4670b; }
    .who { display: flex; align-items: center; gap: 12px; min-width: 240px; }
    .who strong { display: block; }
    .who small { color: var(--muted); }
    .av { width: 38px; height: 38px; border-radius: 50%; background: #e8efff; color: #0b2a6f; display: grid; place-items: center; font-weight: 700; font-size: 13px; flex: none; overflow: hidden; }
    .av.grand { width: 64px; height: 64px; font-size: 20px; }
    .av img { width: 100%; height: 100%; object-fit: cover; }
    .role { display: inline-block; padding: 3px 10px; border-radius: 999px; background: #eef3fc; color: #1a4fa8; font-size: 12px; font-weight: 700; }
    .badge.ACTIF { background: #dcf5e7; color: #13814f; }
    .badge.EN_ATTENTE_VALIDATION { background: #fff1df; color: #c4670b; }
    .badge.SUSPENDU, .badge.DESACTIVE { background: #fde4e2; color: #c8322a; }
    tr.detail td { background: #fafcff; }
.detail-grid { display: grid; grid-template-columns: 220px 1fr 1fr 1.4fr; gap: 24px; padding: 6px 4px; }
.activite p span { min-width: 80px; }
    .detail-id { display: flex; align-items: center; gap: 12px; }
    .detail-id small { display: block; color: var(--muted); }
    h3 { font-size: 13px; text-transform: uppercase; letter-spacing: .6px; color: var(--muted); margin: 0 0 8px; }
    .detail-grid p { margin: 4px 0; }
    .detail-grid p span { display: inline-block; min-width: 130px; color: var(--muted); font-size: 13px; }
    @media (max-width: 900px) { .kpis { grid-template-columns: repeat(2, 1fr); } .detail-grid { grid-template-columns: 1fr; } }
  `],
})
export class AdminUtilisateurs implements OnInit {
  private http = inject(HttpClient);

  comptes = signal<Compte[]>([]);
  chargement = signal(true);
  filtre = signal('TOUS');
  roleFiltre = signal('TOUS');
  recherche = signal('');
  ouvert = signal<number | null>(null);
  detail = signal<Detail | null>(null);
  aSupprimer = signal<number | null>(null);
  message = signal<{ ok: boolean; texte: string } | null>(null);

  rolesListe = ['TOURISTE', 'PRESTATAIRE', 'GUIDE', 'CHAUFFEUR', 'ADMIN'];
  filtres = [
    { valeur: 'TOUS', label: 'Tous les comptes' },
    { valeur: 'EN_ATTENTE_VALIDATION', label: 'En attente' },
    { valeur: 'ACTIF', label: 'Actifs' },
    { valeur: 'SUSPENDU', label: 'Suspendus' },
  ];

  visibles = computed(() => {
    const q = this.recherche().trim().toLowerCase();
    return this.comptes().filter((u) =>
      (this.filtre() === 'TOUS' || u.statut === this.filtre())
      && (this.roleFiltre() === 'TOUS' || u.role === this.roleFiltre())
      && (!q || `${u.prenom} ${u.nom} ${u.email ?? ''} ${u.telephone ?? ''}`.toLowerCase().includes(q)));
  });

  constructor() {
    // Le champ de recherche de la barre du haut envoie ?q=...
    inject(ActivatedRoute).queryParamMap.pipe(takeUntilDestroyed())
      .subscribe((p) => this.recherche.set(p.get('q') ?? ''));
  }

  ngOnInit() { this.charger(); }

  compter(valeur: string) {
    return valeur === 'TOUS' ? this.comptes().length : this.comptes().filter((u) => u.statut === valeur).length;
  }
  libelleRole(r: string) { return ROLES[r] ?? r; }
  libelleStatut(s: string) { return STATUTS[s] ?? s; }
  nettoyer(valeur: string | null | undefined) { return (valeur ?? '').replace(/_/g, ' '); }
  initiales(u: Compte) { return `${u.prenom?.[0] ?? ''}${u.nom?.[0] ?? ''}`.toUpperCase(); }

  charger() {
    this.http.get<Compte[]>(`${API}/utilisateurs`).subscribe({
      next: (l) => { this.comptes.set(l); this.chargement.set(false); },
      error: () => { this.chargement.set(false); this.signaler(false, 'Impossible de charger les comptes.'); },
    });
  }

  changer(u: Compte, statut: string) {
    this.http.patch<Compte>(`${API}/admin/utilisateurs/${u.idUtilisateur}/statut`, { statut }).subscribe({
      next: (r) => {
        this.comptes.update((l) => l.map((c) => (c.idUtilisateur === r.idUtilisateur ? { ...c, statut: r.statut } : c)));
        this.signaler(true, `Compte de ${u.prenom} ${u.nom} : ${this.libelleStatut(r.statut)} ✓`);
      },
      error: (e) => this.signaler(false, e.error?.message || 'Échec de la modification.'),
    });
  }

  supprimer(u: Compte) {
    this.http.delete(`${API}/utilisateurs/${u.idUtilisateur}`).subscribe({
      next: () => {
        this.comptes.update((l) => l.filter((c) => c.idUtilisateur !== u.idUtilisateur));
        this.aSupprimer.set(null);
        if (this.ouvert() === u.idUtilisateur) this.ouvert.set(null);
        this.signaler(true, `Compte de ${u.prenom} ${u.nom} supprimé ✓`);
      },
      error: (e) => { this.aSupprimer.set(null); this.signaler(false, e.error?.message || 'Échec de la suppression.'); },
    });
  }

  voirDetail(u: Compte) {
    if (this.ouvert() === u.idUtilisateur) { this.ouvert.set(null); return; }
    this.ouvert.set(u.idUtilisateur);
this.detail.set({ chargement: true, profil: null, docs: [], photo: null, reservations: [] });    const id = u.idUtilisateur;
    const urlProfil = u.role === 'TOURISTE' ? `${API}/utilisateurs/${id}/profil-touriste`
      : u.role === 'PRESTATAIRE' ? `${API}/utilisateurs/${id}/prestataire`
        : u.role === 'GUIDE' || u.role === 'CHAUFFEUR' ? `${API}/utilisateurs/${id}/profil-professionnel` : null;
    const avecDocs = ['PRESTATAIRE', 'GUIDE', 'CHAUFFEUR'].includes(u.role);
    forkJoin({
      profil: urlProfil ? this.http.get<any>(urlProfil).pipe(catchError(() => of(null))) : of(null),
      docs: avecDocs
        ? this.http.get<any[]>(`${API}/documents/mes-documents`, { params: { idUtilisateur: id } }).pipe(catchError(() => of([])))
        : of([] as any[]),
      photo: this.http.get<{ photo: string | null }>(`${API}/utilisateurs/${id}/photo`).pipe(catchError(() => of({ photo: null }))),
      reservations: u.role === 'TOURISTE'
        ? this.http.get<any[]>(`${API}/reservations/client/${id}`).pipe(catchError(() => of(null)))
        : of([] as any[]),
    }).subscribe((r) => {
if (this.ouvert() === id) this.detail.set({ chargement: false, profil: r.profil, docs: r.docs, photo: r.photo.photo, reservations: r.reservations });    });
  }

  lignesProfil(role: string, p: any): [string, string][] {
    if (!p) return [];
    if (role === 'TOURISTE') return [['Langue', p.langue ?? ''], ['Pays', p.pays ?? ''], ['Préférences', p.preferences ?? '']];
    if (role === 'PRESTATAIRE') {
      return [['Raison sociale', p.raisonSociale ?? ''], ['Matricule fiscal', p.matriculeFiscal ?? ''],
        ['Adresse', p.adresse ?? ''], ['Description', p.description ?? '']];
    }
    return [['Disponibilité', p.disponibilite ?? ''], ['Expérience', p.experienceAns != null ? `${p.experienceAns} ans` : ''],
      ['Langues', p.langues ?? ''], ['Description', p.description ?? '']];
  }

  private signaler(ok: boolean, texte: string) {
    this.message.set({ ok, texte });
    setTimeout(() => this.message.set(null), 4000);
  }
}