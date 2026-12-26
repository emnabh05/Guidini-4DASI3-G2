import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Session, Utilisateur } from '../session';
import { Profil } from './profil';

const API = '/api/utilisateurs';

describe('Profil', () => {
  it('répercute le nom et la photo dans la session, donc dans la barre', () => {
    const utilisateur = signal<Utilisateur | null>({ id: 9, role: 'TOURISTE', prenom: 'Touriste', nom: 'Test' });
    const session = {
      utilisateur, photo: signal<string | null>(null), redirectionPour: () => '/touriste',
      majPhoto: (id: number, photo: string | null) => {
        if (utilisateur()?.id === id) session.photo.set(photo);
      },
      majIdentite: (prenom: string, nom: string) => utilisateur.update((u) => ({ ...u!, prenom, nom })),
    };
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: Session, useValue: session }],
    });
    const http = TestBed.inject(HttpTestingController);
    const page = TestBed.createComponent(Profil).componentInstance;
    page.ngOnInit();
    http.expectOne(`${API}/me`).flush({ idUtilisateur: 9, prenom: 'Touriste', nom: 'Test', email: 'a@b.tn', telephone: null, role: 'TOURISTE', statut: 'ACTIF' });
    http.expectOne(`${API}/9/profil-touriste`).flush({ langue: 'fr' });
    http.expectOne(`${API}/9/photo`).flush({ photo: 'data:ancienne' });
    expect(session.photo()).toBe('data:ancienne');

    page.identite = { prenom: 'Lina', nom: 'Sassi', telephone: '' };
    page.enregistrerIdentite();
    http.expectOne(`${API}/9`).flush({ prenom: 'Lina', nom: 'Sassi', telephone: null });
    expect(utilisateur()).toMatchObject({ prenom: 'Lina', nom: 'Sassi' });

    page.supprimerPhoto();
    http.expectOne(`${API}/9/photo`).flush(null);
    expect(session.photo()).toBeNull();
    http.verify();
  });
});
