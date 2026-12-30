import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { DocumentsCompte } from '../admin-historique/documents-compte';
import { Session } from '../session';
import { MesDocuments } from './mes-documents';

const document1 = {
  idDocument: 3, typeDocument: 'CIN', numeroDocument: null, dateExpiration: null, cheminFichier: 'cin.pdf',
  statutVerification: 'EN_ATTENTE', motifRefus: null, dateDepot: '2026-12-30T10:00:00',
};

describe('documents professionnels', () => {
  let http: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: Session, useValue: { utilisateur: () => ({ id: 5, role: 'GUIDE' }) } }],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('envoie le contenu du fichier, pas seulement son nom', async () => {
    const page = TestBed.createComponent(MesDocuments);
    page.detectChanges();
    http.expectOne((r) => r.url === '/api/documents/mes-documents').flush([]);
    page.componentInstance.form.typeDocument = 'CIN';
    page.componentInstance.fichier.set(new File(['%PDF-1.7'], 'cin.pdf'));
    await page.componentInstance.deposer();
    const envoi = http.expectOne('/api/documents');
    expect(envoi.request.body).toMatchObject({ idUtilisateur: 5, cheminFichier: 'cin.pdf', contenu: btoa('%PDF-1.7') });
    envoi.flush(document1);
    http.expectOne((r) => r.url === '/api/documents/mes-documents').flush([document1]);
    expect(page.componentInstance.fichier()).toBeNull();
  });

  it('refuse un fichier de plus de 5 Mo sans l’envoyer', () => {
    const page = TestBed.createComponent(MesDocuments);
    page.detectChanges();
    http.expectOne((r) => r.url === '/api/documents/mes-documents').flush([]);
    const gros = new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'gros.pdf');
    page.componentInstance.choisirFichier({ target: { files: [gros], value: '' } } as unknown as Event);
    expect(page.componentInstance.fichier()).toBeNull();
    expect(page.componentInstance.message()?.ok).toBe(false);
  });

  it('l’admin valide un document puis reçoit le statut du compte ; un refus demande un motif', () => {
    const page = TestBed.createComponent(DocumentsCompte);
    page.componentRef.setInput('idUtilisateur', 5);
    const statuts: string[] = [];
    page.componentInstance.statutCompte.subscribe((s) => statuts.push(s));
    page.detectChanges();
    http.expectOne((r) => r.url === '/api/documents/mes-documents').flush([document1]);
    page.detectChanges();
    expect(page.nativeElement.textContent).toContain('cin.pdf');

    const d = page.componentInstance.documents()[0];
    page.componentInstance.decider(d, 'REFUSE', '  ');
    expect(page.componentInstance.erreur()).toContain('motif');

    page.componentInstance.decider(d, 'VALIDE');
    const envoi = http.expectOne('/api/admin/documents/3/validation');
    expect(envoi.request.body).toEqual({ decision: 'VALIDE', motifRefus: null });
    envoi.flush({ ...document1, statutVerification: 'VALIDE' });
    http.expectOne('/api/utilisateurs/5').flush({ statut: 'ACTIF' });
    expect(statuts).toEqual(['ACTIF']);
  });
});
