import { HttpClient } from '@angular/common/http';
import { Component, OnInit, inject, input, output, signal } from '@angular/core';
import { DocumentResponse, libelleDocument, libelleStatutDocument, telechargerDocument } from '../mes-documents/documents';

/** Documents d'un compte professionnel, vus par l'administrateur : ouvrir le fichier, valider ou refuser. */
@Component({
  selector: 'app-documents-compte',
  template: `
    <h4>Documents</h4>
    @if (chargement()) {
      <p>Chargement…</p>
    } @else {
      <ul>
        @for (d of documents(); track d.idDocument) {
          <li>
            <div>
              <strong>{{ libelle(d.typeDocument) }}</strong>
              <small>{{ d.cheminFichier }}@if (d.numeroDocument) { · n° {{ d.numeroDocument }} }</small>
              @if (d.motifRefus) { <small class="motif">Motif : {{ d.motifRefus }}</small> }
            </div>
            <span class="badge" [class]="d.statutVerification">{{ statut(d.statutVerification) }}</span>
            <button type="button" class="neutre" (click)="telecharger(d)">Télécharger</button>
            @if (d.statutVerification === 'EN_ATTENTE') {
              @if (aRefuser() === d.idDocument) {
                <input #motif maxlength="500" placeholder="Motif du refus" aria-label="Motif du refus" />
                <button type="button" class="ko" [disabled]="enCours()" (click)="decider(d, 'REFUSE', motif.value)">Confirmer</button>
                <button type="button" class="neutre" (click)="aRefuser.set(null)">Annuler</button>
              } @else {
                <button type="button" class="ok" [disabled]="enCours()" (click)="decider(d, 'VALIDE')">Valider</button>
                <button type="button" class="ko" [disabled]="enCours()" (click)="aRefuser.set(d.idDocument)">Refuser</button>
              }
            }
          </li>
        } @empty {
          @if (!erreur()) { <li>Aucun document déposé.</li> }
        }
      </ul>
      <p class="aide">Le compte devient actif quand tous les documents demandés pour son rôle sont validés.</p>
    }
    @if (erreur()) { <p class="motif" role="alert">{{ erreur() }}</p> }
  `,
  styles: [`
    h4 { margin: 0 0 8px; color: #0b2a6f; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 10px 12px; background: #fff;
      border: 1px solid #e5e7eb; border-radius: 10px; }
    li div { display: grid; gap: 2px; flex: 1 1 200px; }
    small, .aide { color: #666; }
    .aide { font-size: 13px; margin: 8px 0 16px; }
    small.motif, .motif { color: #b91c1c; }
    .badge { padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; }
    .EN_ATTENTE { background: #fef3c7; color: #92400e; }
    .VALIDE { background: #dcfce7; color: #166534; }
    .REFUSE { background: #fee2e2; color: #991b1b; }
    input { padding: 6px 10px; border: 1px solid #d5dbe8; border-radius: 8px; font: inherit; font-size: 13px; }
    button { padding: 6px 12px; border-radius: 8px; border: 1px solid transparent; cursor: pointer; font: inherit; font-size: 13px; }
    button:disabled { opacity: .5; cursor: default; }
    .ok { background: #16a34a; color: #fff; }
    .ko { background: #fff; color: #b91c1c; border-color: #fca5a5; }
    .neutre { background: #fff; color: #0b2a6f; border-color: #d5dbe8; }
  `],
})
export class DocumentsCompte implements OnInit {
  private readonly http = inject(HttpClient);

  readonly idUtilisateur = input.required<number>();
  /** Statut du compte relu dans MS1 après une décision. */
  readonly statutCompte = output<string>();

  readonly documents = signal<DocumentResponse[]>([]);
  readonly chargement = signal(true);
  readonly enCours = signal(false);
  readonly aRefuser = signal<number | null>(null);
  readonly erreur = signal('');

  protected readonly libelle = libelleDocument;
  protected readonly statut = libelleStatutDocument;

  ngOnInit() {
    this.http.get<DocumentResponse[]>('/api/documents/mes-documents', { params: { idUtilisateur: this.idUtilisateur() } }).subscribe({
      next: (d) => { this.documents.set(d); this.chargement.set(false); },
      error: () => { this.erreur.set('Impossible de charger les documents.'); this.chargement.set(false); },
    });
  }

  telecharger(d: DocumentResponse) {
    this.erreur.set('');
    telechargerDocument(this.http, d).subscribe({
      error: (e) => this.erreur.set(e.status === 404 ? 'Aucun fichier enregistré pour ce document.' : 'Le téléchargement a échoué.'),
    });
  }

  decider(d: DocumentResponse, decision: 'VALIDE' | 'REFUSE', motif = '') {
    const motifRefus = motif.trim() || null;
    if (decision === 'REFUSE' && !motifRefus) { this.erreur.set('Le motif du refus est obligatoire.'); return; }
    this.erreur.set('');
    this.enCours.set(true);
    this.http.put<DocumentResponse>(`/api/admin/documents/${d.idDocument}/validation`, { decision, motifRefus }).subscribe({
      next: (maj) => {
        this.documents.update((l) => l.map((x) => (x.idDocument === maj.idDocument ? maj : x)));
        this.aRefuser.set(null);
        this.enCours.set(false);
        this.http.get<{ statut: string }>(`/api/utilisateurs/${this.idUtilisateur()}`).subscribe({
          next: (u) => this.statutCompte.emit(u.statut),
          error: () => this.erreur.set('Décision enregistrée. Actualisez la page pour voir le statut du compte.'),
        });
      },
      error: (e) => { this.enCours.set(false); this.erreur.set(e.error?.message || 'La décision n’a pas été enregistrée.'); },
    });
  }
}
