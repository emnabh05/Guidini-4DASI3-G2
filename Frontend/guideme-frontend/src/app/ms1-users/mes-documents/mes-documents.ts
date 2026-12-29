import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Session } from '../session';

interface DocumentResponse {
  idDocument: number;
  typeDocument: string;
  numeroDocument: string | null;
  dateExpiration: string | null;
  cheminFichier: string;
  statutVerification: 'EN_ATTENTE' | 'VALIDE' | 'REFUSE';
  motifRefus: string | null;
  dateDepot: string;
}

const LIBELLES: Record<string, string> = {
  CIN: "Carte d'identité (CIN)", PASSEPORT: 'Passeport', CARTE_PRO_GUIDE: 'Carte professionnelle de guide',
  PERMIS_CONDUIRE: 'Permis de conduire', LICENCE_TRANSPORT: 'Licence de transport', CARTE_GRISE: 'Carte grise',
  ASSURANCE: 'Assurance', LICENCE_AGENCE: "Licence d'agence", REGISTRE_COMMERCE: 'Registre de commerce',
};

const TYPES_PAR_ROLE: Record<string, string[]> = {
  GUIDE: ['CIN', 'PASSEPORT', 'CARTE_PRO_GUIDE'],
  CHAUFFEUR: ['CIN', 'PERMIS_CONDUIRE', 'LICENCE_TRANSPORT', 'CARTE_GRISE', 'ASSURANCE'],
  PRESTATAIRE: ['CIN', 'LICENCE_AGENCE', 'REGISTRE_COMMERCE'],
};

const STATUTS: Record<string, string> = {
  EN_ATTENTE: 'En attente', VALIDE: 'Validé', REFUSE: 'Refusé',
};

@Component({
  selector: 'app-mes-documents',
  imports: [FormsModule],
  template: `
    <section class="docs">
      <h2>Mes documents</h2>
      <p class="aide">Déposez les justificatifs demandés. L'administrateur les vérifiera pour activer votre compte.</p>

      @if (documents().length === 0) {
        <p class="vide">Aucun document déposé.</p>
      } @else {
        <ul class="liste">
          @for (d of documents(); track d.idDocument) {
            <li>
              <div>
                <strong>{{ libelle(d.typeDocument) }}</strong>
                <span class="fichier">{{ d.cheminFichier }}</span>
                @if (d.statutVerification === 'REFUSE' && d.motifRefus) {
                  <span class="motif">Motif : {{ d.motifRefus }}</span>
                }
              </div>
              <span class="badge" [class]="d.statutVerification">{{ statut(d.statutVerification) }}</span>
            </li>
          }
        </ul>
      }

      <h3>Ajouter un document</h3>
      <form (ngSubmit)="deposer()" class="form">
        <label>Type
          <select name="type" [(ngModel)]="form.typeDocument" required>
            @for (t of types(); track t) { <option [value]="t">{{ libelle(t) }}</option> }
          </select>
        </label>
        <label>Numéro (optionnel)
          <input name="numero" [(ngModel)]="form.numeroDocument" maxlength="100" />
        </label>
        <label>Date d'expiration (optionnelle)
          <input name="exp" type="date" [(ngModel)]="form.dateExpiration" />
        </label>
        <label>Fichier
          <input type="file" (change)="choisirFichier($event)" accept=".pdf,.jpg,.jpeg,.png" />
        </label>
        @if (form.cheminFichier) { <p class="fichier">Fichier choisi : {{ form.cheminFichier }}</p> }
        <button type="submit" [disabled]="!form.typeDocument || !form.cheminFichier">Envoyer</button>
      </form>

      @if (message()) { <p [class]="message()!.ok ? 'ok' : 'ko'">{{ message()!.texte }}</p> }
    </section>
  `,
  styles: [`
    .docs { background: #fff; border-radius: 16px; padding: 20px 24px; margin-top: 16px;
      box-shadow: 0 2px 12px rgba(0,0,0,.06); }
    h2 { margin: 0 0 4px; color: #0b2a6f; }
    h3 { margin: 20px 0 8px; font-size: 1rem; }
    .aide, .vide, .fichier { color: #666; font-size: .85rem; }
    .liste { list-style: none; padding: 0; margin: 12px 0; display: grid; gap: 8px; }
    .liste li { display: flex; justify-content: space-between; align-items: center; gap: 12px;
      padding: 10px 12px; border: 1px solid #e5e7eb; border-radius: 10px; }
    .liste li div { display: grid; gap: 2px; }
    .motif { color: #b91c1c; font-size: .85rem; }
    .badge { padding: 4px 12px; border-radius: 999px; font-size: .8rem; font-weight: 600; white-space: nowrap; }
    .EN_ATTENTE { background: #fef3c7; color: #92400e; }
    .VALIDE { background: #dcfce7; color: #166534; }
    .REFUSE { background: #fee2e2; color: #991b1b; }
    .form { display: grid; gap: 12px; }
    label { display: grid; gap: 4px; font-size: .85rem; font-weight: 600; }
    input, select { padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 8px; font: inherit; }
    button { justify-self: start; padding: 10px 20px; border: 0; border-radius: 999px;
      background: #f97316; color: #fff; font: inherit; font-weight: 600; cursor: pointer; }
    button:disabled { opacity: .5; cursor: not-allowed; }
    .ok { color: #166534; } .ko { color: #b91c1c; }
  `],
})
export class MesDocuments implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);

  readonly documents = signal<DocumentResponse[]>([]);
  readonly message = signal<{ ok: boolean; texte: string } | null>(null);
  readonly types = computed(() => TYPES_PAR_ROLE[this.session.utilisateur()?.role ?? ''] ?? []);

  form = { typeDocument: '', numeroDocument: '', dateExpiration: '', cheminFichier: '' };

  ngOnInit() {
    this.charger();
  }

  libelle(t: string) { return LIBELLES[t] ?? t; }
  statut(s: string) { return STATUTS[s] ?? s; }

   private charger() {
    const id = this.session.utilisateur()?.id;
    if (!id) return;
    this.http.get<DocumentResponse[]>('/api/documents/mes-documents', { params: { idUtilisateur: id } }).subscribe({
      next: (d) => this.documents.set(d),
      error: () => this.signaler(false, 'Impossible de charger vos documents.'),
    });
  }

  choisirFichier(e: Event) {
    const f = (e.target as HTMLInputElement).files?.[0];
    // MS1 ne stocke que le nom/chemin du fichier (pas d'upload binaire).
    this.form.cheminFichier = f ? f.name : '';
  }

  deposer() {
    const id = this.session.utilisateur()?.id;
    if (!id) return;
    this.http.post('/api/documents', {
      idUtilisateur: id,
      typeDocument: this.form.typeDocument,
      numeroDocument: this.form.numeroDocument.trim() || null,
      dateExpiration: this.form.dateExpiration || null,
      cheminFichier: this.form.cheminFichier,
    }).subscribe({
      next: () => {
        this.form = { typeDocument: '', numeroDocument: '', dateExpiration: '', cheminFichier: '' };
        this.signaler(true, 'Document envoyé ✓');
        this.charger();
      },
      error: (e) => this.signaler(false, e.error?.message || e.error?.detail || "Échec de l'envoi."),
    });
  }

  private signaler(ok: boolean, texte: string) {
    this.message.set({ ok, texte });
    setTimeout(() => this.message.set(null), 4000);
  }
}