import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Session } from '../session';
import { DocumentResponse, libelleDocument, libelleStatutDocument, telechargerDocument } from './documents';

const TYPES_PAR_ROLE: Record<string, string[]> = {
  GUIDE: ['CIN', 'PASSEPORT', 'CARTE_PRO_GUIDE'],
  CHAUFFEUR: ['CIN', 'PERMIS_CONDUIRE', 'LICENCE_TRANSPORT', 'CARTE_GRISE', 'ASSURANCE'],
  PRESTATAIRE: ['CIN', 'LICENCE_AGENCE', 'REGISTRE_COMMERCE'],
};

const TAILLE_MAX = 5 * 1024 * 1024;

/** Contenu du fichier en base64, sans le préfixe « data:…; ». */
const enBase64 = (fichier: File) => new Promise<string>((ok, ko) => {
  const lecteur = new FileReader();
  lecteur.onload = () => ok((lecteur.result as string).split(',')[1] ?? '');
  lecteur.onerror = () => ko(lecteur.error);
  lecteur.readAsDataURL(fichier);
});

@Component({
  selector: 'app-mes-documents',
  imports: [FormsModule],
  template: `
    <section class="docs">
      <h2>Mes documents</h2>
      <p class="aide">Déposez les justificatifs demandés. Votre compte est activé quand l'administrateur les a tous validés{{ guide() ? ' (CIN ou passeport, au choix)' : '' }}.</p>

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
              <button type="button" class="lien" (click)="telecharger(d)">Télécharger</button>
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
        <label>Fichier (PDF, JPEG ou PNG, 5 Mo maximum)
          <input type="file" (change)="choisirFichier($event)" accept=".pdf,.jpg,.jpeg,.png" />
        </label>
        @if (fichier(); as f) { <p class="fichier">Fichier choisi : {{ f.name }}</p> }
        <button type="submit" [disabled]="!form.typeDocument || !fichier() || envoi()">{{ envoi() ? 'Envoi…' : 'Envoyer' }}</button>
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
    .lien { margin-left: auto; padding: 4px 12px; background: #fff; color: #0b2a6f; border: 1px solid #d1d5db; font-size: .8rem; }
    .ok { color: #166534; } .ko { color: #b91c1c; }
  `],
})
export class MesDocuments implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly session = inject(Session);

  readonly documents = signal<DocumentResponse[]>([]);
  readonly message = signal<{ ok: boolean; texte: string } | null>(null);
  readonly types = computed(() => TYPES_PAR_ROLE[this.session.utilisateur()?.role ?? ''] ?? []);

  readonly guide = computed(() => this.session.utilisateur()?.role === 'GUIDE');
  readonly fichier = signal<File | null>(null);
  readonly envoi = signal(false);

  form = { typeDocument: '', numeroDocument: '', dateExpiration: '' };

  ngOnInit() {
    this.charger();
  }

  protected readonly libelle = libelleDocument;
  protected readonly statut = libelleStatutDocument;

   private charger() {
    const id = this.session.utilisateur()?.id;
    if (!id) return;
    this.http.get<DocumentResponse[]>('/api/documents/mes-documents', { params: { idUtilisateur: id } }).subscribe({
      next: (d) => this.documents.set(d),
      error: () => this.signaler(false, 'Impossible de charger vos documents.'),
    });
  }

  choisirFichier(e: Event) {
    const champ = e.target as HTMLInputElement;
    const f = champ.files?.[0] ?? null;
    champ.value = ''; // le même fichier peut être choisi à nouveau ; son nom reste affiché sous le champ
    if (f && f.size > TAILLE_MAX) {
      this.fichier.set(null);
      this.signaler(false, 'Fichier trop volumineux (5 Mo maximum).');
      return;
    }
    if (f) this.fichier.set(f);
  }

  telecharger(d: DocumentResponse) {
    telechargerDocument(this.http, d).subscribe({
      error: (e) => this.signaler(false, e.status === 404 ? 'Aucun fichier enregistré pour ce document.' : 'Le téléchargement a échoué.'),
    });
  }

  async deposer() {
    const id = this.session.utilisateur()?.id;
    const fichier = this.fichier();
    if (!id || !fichier || this.envoi()) return;
    this.envoi.set(true);
    let contenu: string;
    try {
      contenu = await enBase64(fichier);
    } catch {
      this.envoi.set(false);
      this.signaler(false, 'Ce fichier ne peut pas être lu.');
      return;
    }
    this.http.post('/api/documents', {
      idUtilisateur: id,
      typeDocument: this.form.typeDocument,
      numeroDocument: this.form.numeroDocument.trim() || null,
      dateExpiration: this.form.dateExpiration || null,
      cheminFichier: fichier.name,
      contenu,
    }).subscribe({
      next: () => {
        this.form = { typeDocument: '', numeroDocument: '', dateExpiration: '' };
        this.fichier.set(null);
        this.envoi.set(false);
        this.signaler(true, 'Document envoyé ✓');
        this.charger();
      },
      error: (e) => {
        this.envoi.set(false);
        this.signaler(false, e.error?.message || e.error?.detail || "Échec de l'envoi.");
      },
    });
  }

  private signaler(ok: boolean, texte: string) {
    this.message.set({ ok, texte });
    setTimeout(() => this.message.set(null), 4000);
  }
}